import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import {
  embudoDe,
  NOMBRE_CANAL,
  NOMBRE_MOTIVO_ASIGNACION,
  nombreCompleto,
  operacionDemanda,
  operacionPropiedad,
  origenDeCanal,
  reglaQueCoincide,
  siguienteRotativo,
  type Canal,
  type ClaveEmbudo,
  type MotivoAsignacion,
  type OperacionOportunidad,
  type TipoConsulta,
  type TipoInteraccion,
} from '@/dominio/crm';
import { claveTelefono } from '@/dominio/telefono';
import { config } from '../config';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/crm';
import * as parametros from '../repos/parametros';
import * as personas from '../repos/personas';
import type { Ejecutor } from '../repos/tipos';
import { encolarCorreo } from './correo';
import { ErrorApp } from './errores';

// Núcleo del CRM: toda consulta (formulario del portal, WhatsApp por la API, carga manual) pasa por
// acá. Reconoce a la persona (correo o teléfono), suma la consulta a su oportunidad abierta del mismo
// embudo o crea una nueva, la asigna (captador de la propiedad → quien ya la atendía → reglas →
// rotativa), deja todo en la línea de tiempo y avisa al responsable. El worker vigila el SLA.

export const VERSION_POLITICA_CONSULTAS = '2026-12';

export const PARAM = {
  slaMinutos: 'crm.sla_primera_respuesta_min',
  slaReasignar: 'crm.sla_reasignar_al_vencer',
  alCaptador: 'crm.asignar_al_captador',
} as const;

export const minutosSla = (ex: Ejecutor = pool()) => parametros.leer(ex, PARAM.slaMinutos, 60);

export interface ConsultaEntrante {
  persona: { nombre: string; apellido: string | null; email: string | null; telefono: string | null };
  /** Persona ya elegida en el panel (carga manual): no se busca por correo ni teléfono. */
  personaId?: number | null;
  canal: Canal;
  tipo: TipoConsulta;
  operacion?: OperacionOportunidad | null;
  propiedadId?: number | null;
  /** Dónde está la propiedad del propietario (captación), para las reglas por zona. */
  ubicacionId?: number | null;
  mensaje: string | null;
  titulo?: string | null;
  utm?: { fuente: string | null; medio: string | null; campana: string | null };
  integracionId?: number | null;
  cuentaId?: number | null;
  /** Usuario del equipo que la cargó a mano (si no, entró sola). */
  registradoPor?: number | null;
  /** Responsable elegido a mano (carga manual): no se aplica la asignación automática. */
  responsableId?: number | null;
  externoId?: string | null;
  fecha?: Date | null;
  ip?: string | null;
  agente?: string | null;
  /** Formulario web: aceptó la política (obligatorio) y, aparte, recibir novedades. */
  consentimiento?: { comunicaciones: boolean; formulario: string } | null;
}

export interface ResultadoConsulta {
  personaId: number;
  oportunidadId: number;
  consultaId: number;
  personaNueva: boolean;
  oportunidadNueva: boolean;
  responsableId: number | null;
  motivo: MotivoAsignacion;
}

const embudoDeConsulta = (tipo: TipoConsulta, op: OperacionOportunidad | null | undefined): ClaveEmbudo =>
  op ? embudoDe(op) : tipo === 'tasacion' || tipo === 'alta_propietario' ? 'captacion' : 'demanda';

const TIPO_INTERACCION_CANAL: Record<Canal, TipoInteraccion> = {
  web: 'nota',
  whatsapp: 'whatsapp',
  instagram: 'instagram',
  telefono: 'llamada',
  salon: 'reunion',
  portal_externo: 'nota',
  email: 'correo',
  otro: 'nota',
};

/** Dirección pública del sitio para los enlaces de los correos (sin APP_URL no se manda correo). */
function enlacePanel(ruta: string): string | null {
  const base = config().APP_URL;
  return base ? `${base.replace(/\/$/, '')}${ruta}` : null;
}

const fechaCorta = (d: Date) => d.toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });

/**
 * Elige el responsable de una oportunidad nueva. Quien no está activo o no atiende oportunidades
 * se saltea. El reparto rotativo se hace por sucursal, con bloqueo, dentro de la transacción.
 */
export async function elegirResponsable(
  cx: PoolConnection,
  d: { embudoId: number; canal: Canal; operacion: OperacionOportunidad; propiedad: Awaited<ReturnType<typeof repo.propiedadParaConsulta>>; ubicacionId: number | null; sucursalId: number; personaResponsable: number | null; excluir?: number | null },
): Promise<{ responsableId: number | null; motivo: MotivoAsignacion }> {
  const agentes = await repo.agentes(cx);
  const disponibles = new Set(agentes.map((a) => a.id).filter((id) => id !== d.excluir));
  if (d.propiedad && (await parametros.leer(cx, PARAM.alCaptador, true))) {
    for (const id of [d.propiedad.captadorId, d.propiedad.responsableId]) if (id && disponibles.has(id)) return { responsableId: id, motivo: 'captador' };
  }
  if (d.personaResponsable && disponibles.has(d.personaResponsable)) return { responsableId: d.personaResponsable, motivo: 'responsable_persona' };
  const regla = reglaQueCoincide(
    await repo.reglas(cx),
    {
      embudoId: d.embudoId,
      canal: d.canal,
      operacion: operacionPropiedad(d.operacion),
      tipoPropiedadId: d.propiedad?.tipoId ?? null,
      ubicaciones: await repo.ubicacionYAncestros(cx, d.propiedad?.ubicacionId ?? d.ubicacionId),
      sucursalId: d.sucursalId,
    },
    disponibles,
  );
  if (regla) return { responsableId: regla.responsableId, motivo: 'regla' };
  const deLaSucursal = agentes.filter((a) => disponibles.has(a.id) && a.sucursalId === d.sucursalId).map((a) => a.id);
  const candidatos = deLaSucursal.length ? deLaSucursal : [...disponibles];
  const siguiente = siguienteRotativo(candidatos, await repo.ultimoRotativo(cx, d.sucursalId));
  if (siguiente === null) return { responsableId: null, motivo: 'sin_agentes' };
  await repo.guardarRotativo(cx, d.sucursalId, siguiente);
  return { responsableId: siguiente, motivo: 'rotativa' };
}

/** Procesa una consulta dentro de una transacción abierta. */
export async function procesarConsulta(cx: PoolConnection, d: ConsultaEntrante): Promise<ResultadoConsulta> {
  const email = d.persona.email?.trim().toLowerCase() || null;
  const telefono = d.persona.telefono?.trim() || null;
  const telClave = claveTelefono(telefono);
  if (!d.personaId && !email && !telClave) throw new ErrorApp(400, 'sin_contacto', 'Hace falta un correo o un teléfono válido para poder responder.');

  const propiedad = d.propiedadId ? await repo.propiedadParaConsulta(cx, { id: d.propiedadId }) : null;
  if (d.propiedadId && !propiedad) throw new ErrorApp(404, 'propiedad_inexistente', 'No encontramos esa propiedad.');

  // 1. La persona: la que ya existe (y se completa lo que falte) o una nueva.
  let persona = d.personaId ? await personas.basePorId(cx, d.personaId, true) : await personas.buscarParaUnir(cx, email, telClave, true);
  if (d.personaId && !persona) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa persona.');
  const personaNueva = !persona;
  if (persona) {
    await personas.completar(cx, persona.id, { apellido: d.persona.apellido, email, telefono, telefonoClave: telClave });
  } else {
    const id = await personas.crear(cx, {
      nombre: d.persona.nombre.trim(),
      apellido: d.persona.apellido?.trim() || null,
      email,
      telefono,
      telefonoClave: telClave,
      origen: origenDeCanal(d.canal),
      origenDetalle: null,
      responsableId: null,
      sucursalId: propiedad?.sucursalId ?? null,
      creadoPor: d.registradoPor ?? null,
    });
    persona = (await personas.basePorId(cx, id, true))!;
  }

  // 2. La oportunidad: la abierta de ese embudo, o una nueva asignada.
  const claveEmbudo = embudoDeConsulta(d.tipo, d.operacion);
  const embudo = await repo.embudoPorClave(cx, claveEmbudo);
  if (!embudo) throw new Error(`Falta el embudo ${claveEmbudo}`);
  const operacion: OperacionOportunidad =
    d.operacion ?? (claveEmbudo === 'captacion' ? 'venta' : propiedad?.operaciones[0] ? operacionDemanda(propiedad.operaciones[0]) : 'compra');

  let oportunidad = await repo.abiertaDe(cx, persona.id, embudo.id);
  let responsableId: number | null;
  let motivo: MotivoAsignacion;
  const oportunidadNueva = !oportunidad;
  if (oportunidad) {
    responsableId = oportunidad.responsableId;
    motivo = 'existente';
    await repo.tocar(cx, oportunidad.id);
  } else {
    const sucursalId = propiedad?.sucursalId ?? persona.sucursalId ?? 1;
    ({ responsableId, motivo } =
      d.responsableId !== undefined && d.responsableId !== null
        ? { responsableId: d.responsableId, motivo: 'existente' as MotivoAsignacion }
        : await elegirResponsable(cx, { embudoId: embudo.id, canal: d.canal, operacion, propiedad, ubicacionId: d.ubicacionId ?? null, sucursalId, personaResponsable: persona.responsableId }));
    const id = await repo.crear(cx, {
      personaId: persona.id,
      embudoId: embudo.id,
      etapaId: embudo.primeraEtapaId,
      operacion,
      propiedadId: propiedad?.id ?? null,
      responsableId,
      sucursalId,
      titulo: d.titulo ?? null,
      montoEstimado: null,
      moneda: null,
      creadoPor: d.registradoPor ?? null,
    });
    await repo.registrarCambio(cx, { oportunidadId: id, tipo: 'etapa', etapaNueva: embudo.primeraEtapaId, usuarioId: d.registradoPor ?? null });
    if (responsableId) await repo.registrarCambio(cx, { oportunidadId: id, tipo: 'responsable', responsableNuevo: responsableId, usuarioId: d.registradoPor ?? null });
    oportunidad = (await repo.base(cx, id))!;
  }
  if (!persona.responsableId && responsableId) await personas.asignarResponsable(cx, persona.id, responsableId);

  // 3. La consulta y la línea de tiempo.
  const consultaId = await repo.crearConsulta(cx, {
    personaId: persona.id,
    oportunidadId: oportunidad.id,
    propiedadId: propiedad?.id ?? null,
    tipo: d.tipo,
    canal: d.canal,
    mensaje: d.mensaje,
    utm: d.utm ?? { fuente: null, medio: null, campana: null },
    integracionId: d.integracionId ?? null,
    cuentaId: d.cuentaId ?? null,
    registradoPor: d.registradoPor ?? null,
    ip: d.ip ?? null,
  });
  const resumen = d.mensaje?.trim() || (propiedad ? `Consulta por ${propiedad.codigo} (${NOMBRE_CANAL[d.canal]}).` : `Consulta por ${NOMBRE_CANAL[d.canal]}.`);
  await repo.crearInteraccion(cx, {
    personaId: persona.id,
    oportunidadId: oportunidad.id,
    propiedadId: propiedad?.id ?? null,
    tipo: TIPO_INTERACCION_CANAL[d.canal],
    direccion: 'entrante',
    resumen,
    externoId: d.externoId ?? null,
    usuarioId: d.registradoPor ?? null,
    integracionId: d.integracionId ?? null,
    ocurrioEn: d.fecha ?? null,
  });
  if (oportunidadNueva) {
    const nombreResp = responsableId ? (await repo.correosDe(cx, [responsableId]))[0]?.nombre : null;
    await repo.crearInteraccion(cx, {
      personaId: persona.id,
      oportunidadId: oportunidad.id,
      propiedadId: null,
      tipo: 'sistema',
      direccion: 'interna',
      resumen: nombreResp ? `Asignada a ${nombreResp}: ${NOMBRE_MOTIVO_ASIGNACION[motivo]}.` : 'Sin responsable: no hay agentes disponibles para asignarla.',
      usuarioId: null,
    });
  }
  // Cargada a mano por teléfono o en la oficina: el contacto ya ocurrió.
  if (d.registradoPor && (d.canal === 'telefono' || d.canal === 'salon')) await marcarContacto(cx, oportunidad.id);

  if (d.consentimiento) {
    const c = { personaId: persona.id, version: VERSION_POLITICA_CONSULTAS, canal: 'formulario_web' as const, formulario: d.consentimiento.formulario, ip: d.ip ?? null, agente: d.agente ?? null, registradoPor: null };
    await personas.registrarConsentimiento(cx, { ...c, finalidad: 'tratamiento_datos', otorgado: true });
    await personas.registrarConsentimiento(cx, { ...c, finalidad: 'comunicaciones_comerciales', otorgado: d.consentimiento.comunicaciones });
  }

  // 4. Avisos: al responsable (o a quienes supervisan si no hay).
  const nombre = nombreCompleto({ nombre: d.persona.nombre || 'Alguien', apellido: d.persona.apellido });
  const enlace = `/personas/${persona.id}#op-${oportunidad.id}`;
  const destinos = responsableId ? [responsableId] : await repo.supervisores(cx, oportunidad.sucursalId);
  const detalle = propiedad ? `consulta por ${propiedad.codigo}` : claveEmbudo === 'captacion' ? 'quiere vender o alquilar su propiedad' : 'busca propiedad';
  if (responsableId !== d.registradoPor || !d.registradoPor) {
    await repo.notificar(cx, destinos, {
      tipo: oportunidadNueva ? 'crm.consulta_nueva' : 'crm.consulta_repetida',
      titulo: oportunidadNueva ? `Nueva consulta de ${nombre}` : `${nombre} volvió a escribir`,
      cuerpo: `${NOMBRE_CANAL[d.canal]} · ${detalle}${d.mensaje ? `: ${d.mensaje.slice(0, 200)}` : ''}`,
      enlace,
    });
  }
  const url = enlacePanel(enlace);
  if (oportunidadNueva && url && !d.registradoPor) {
    const vence = new Date(oportunidad.creadoEn.getTime() + (await minutosSla(cx)) * 60_000);
    for (const u of await repo.correosDe(cx, destinos)) {
      await encolarCorreo(cx, {
        plantilla: 'crm.consulta_nueva',
        destinatario: u.email,
        usuarioDestinoId: u.id,
        entidad: 'oportunidad',
        entidadId: oportunidad.id,
        variables: { nombre: u.nombre, persona: nombre, canal: NOMBRE_CANAL[d.canal], detalle, mensaje: d.mensaje?.slice(0, 1000) || 'Sin mensaje.', vence: fechaCorta(vence), enlace: url },
      });
    }
  }
  await auditoria.registrar(cx, {
    usuarioId: d.registradoPor ?? null,
    accion: oportunidadNueva ? 'crm.consulta_nueva' : 'crm.consulta_sumada',
    entidad: 'oportunidades',
    entidadId: oportunidad.id,
    detalle: { consultaId, personaId: persona.id, personaNueva, canal: d.canal, responsableId, motivo, integracionId: d.integracionId ?? null },
    ip: d.ip ?? null,
  });
  return { personaId: persona.id, oportunidadId: oportunidad.id, consultaId, personaNueva, oportunidadNueva, responsableId, motivo };
}

/** Primer contacto con la persona: cumple el SLA y cierra su tarea. */
export async function marcarContacto(cx: PoolConnection, oportunidadId: number): Promise<void> {
  if (await repo.marcarPrimerContacto(cx, oportunidadId, new Date())) await repo.cerrarTareasSla(cx, oportunidadId);
}

/**
 * Lo llama el worker cada minuto: por cada oportunidad que pasó el plazo sin primer contacto crea una
 * tarea (una sola vez), avisa al responsable y a quienes supervisan y, si está configurado, la reasigna
 * por reparto rotativo a otra persona.
 */
export async function vigilarSla(): Promise<number> {
  const db = pool();
  const minutos = await minutosSla(db);
  if (minutos <= 0) return 0;
  const reasignar = await parametros.leer(db, PARAM.slaReasignar, false);
  let n = 0;
  for (const v of await repo.slaVencidosSinTarea(db, minutos)) {
    const hecho = await enTransaccion(async (cx) => {
      const o = await repo.base(cx, v.id, true);
      if (!o || o.primerContactoEn || o.cerradaEn || o.resultado !== 'abierta' || (await repo.tieneTareaSla(cx, v.id))) return false;
      const supervisores = await repo.supervisores(cx, o.sucursalId);
      let responsable = o.responsableId;
      let accion = 'Contactala lo antes posible.';
      if (reasignar) {
        const propiedad = o.propiedadId ? await repo.propiedadParaConsulta(cx, { id: o.propiedadId }) : null;
        const nuevo = await elegirResponsable(cx, {
          embudoId: o.embudoId,
          canal: 'otro',
          operacion: o.operacion,
          propiedad: null,
          ubicacionId: propiedad?.ubicacionId ?? null,
          sucursalId: o.sucursalId ?? 1,
          personaResponsable: null,
          excluir: o.responsableId,
        });
        if (nuevo.responsableId && nuevo.responsableId !== o.responsableId) {
          await repo.asignar(cx, o.id, nuevo.responsableId, null);
          await repo.registrarCambio(cx, { oportunidadId: o.id, tipo: 'responsable', responsableAnterior: o.responsableId, responsableNuevo: nuevo.responsableId, usuarioId: null });
          const [nuevoU] = await repo.correosDe(cx, [nuevo.responsableId]);
          await repo.crearInteraccion(cx, { personaId: o.personaId, oportunidadId: o.id, propiedadId: null, tipo: 'sistema', direccion: 'interna', resumen: `Venció el plazo de primera respuesta: se reasignó a ${nuevoU?.nombre ?? 'otra persona'}.`, usuarioId: null });
          await repo.notificar(cx, [o.responsableId], { tipo: 'crm.sla_reasignada', titulo: `Se reasignó la consulta de ${v.persona}`, cuerpo: `Venció el plazo de ${minutos} minutos sin primer contacto.`, enlace: null });
          responsable = nuevo.responsableId;
          accion = 'Se te asignó porque venció el plazo de quien la tenía: contactala lo antes posible.';
        }
      }
      const enlace = `/personas/${o.personaId}#op-${o.id}`;
      // Sin nadie a quien dársela (ni responsable ni supervisores) no hay tarea posible: se vuelve a mirar en el próximo turno.
      const encargado = responsable ?? supervisores[0] ?? null;
      if (!encargado) return false;
      {
        await repo.crearTarea(cx, {
          titulo: `Responder a ${v.persona}: venció el plazo de primera respuesta`,
          detalle: `Pasaron ${minutos} minutos desde la consulta sin primer contacto registrado.`,
          responsableId: encargado,
          venceEn: new Date(),
          prioridad: 'alta',
          personaId: o.personaId,
          oportunidadId: o.id,
          propiedadId: o.propiedadId,
          origen: 'sla',
          creadoPor: null,
        });
      }
      const avisados = [responsable, ...supervisores];
      await repo.notificar(cx, avisados, { tipo: 'crm.sla_vencido', titulo: `Sin respuesta: ${v.persona}`, cuerpo: `Pasó el plazo de ${minutos} minutos sin primer contacto.`, enlace });
      const url = enlacePanel(enlace);
      if (url) {
        for (const u of await repo.correosDe(cx, [...new Set(avisados.filter((x): x is number => x !== null))])) {
          await encolarCorreo(cx, {
            plantilla: 'crm.sla_vencido',
            destinatario: u.email,
            usuarioDestinoId: u.id,
            entidad: 'oportunidad',
            entidadId: o.id,
            variables: { nombre: u.nombre, persona: v.persona, minutos: String(minutos), accion: u.id === responsable ? accion : 'Revisá si hace falta reasignarla.', enlace: url },
          });
        }
      }
      await auditoria.registrar(cx, { usuarioId: null, accion: 'crm.sla_vencido', entidad: 'oportunidades', entidadId: o.id, detalle: { minutos, responsableAnterior: o.responsableId, responsable } });
      return true;
    });
    if (hecho) n++;
  }
  return n;
}
