import 'server-only';
import {
  type DatosPersona,
  type Direccion,
  type FilaPersona,
  type TipoInteraccion,
  type Ficha,
} from '@/dominio/crm';
import { alcanceDe, tienePermiso } from '@/dominio/permisos';
import { claveTelefono } from '@/dominio/telefono';
import { enTransaccion, pool } from '../db';
import * as agendaRepo from '../repos/agenda';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/crm';
import * as maestros from '../repos/maestros';
import * as parametros from '../repos/parametros';
import * as personas from '../repos/personas';
import * as propiedades from '../repos/propiedades';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { ErrorApp, prohibido } from './errores';
import { aTarjeta, conAcceso, cuentaContacto, motivosPerdida, puedeSobre } from './oportunidades';
import { minutosSla } from './crm';
import { deOportunidades as coincidenciasDe } from './matching';
import type { Usuario } from './sesion';
import * as visitas from './visitas';
import * as tasacionesRepo from '../repos/tasaciones';
import { duracionPorDefecto, tasadores } from './tasaciones';

// Personas y ficha 360: datos de contacto, oportunidades de los dos embudos, línea de tiempo,
// consultas, tareas, propiedades de las que es titular y consentimientos.

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa persona.');

async function alcance(ex: Ejecutor, u: Usuario, permiso: 'personas.ver' | 'personas.editar'): Promise<personas.AlcancePersonas> {
  const a = alcanceDe(u, permiso);
  if (!a) throw prohibido();
  if (a === 'todos') return { tipo: 'todos' };
  if (a === 'sucursal') return { tipo: 'sucursal', sucursalId: await propiedades.sucursalDe(ex, u.id) };
  return { tipo: 'propios', usuarioId: u.id };
}

/** La persona existe y entra en el alcance de quien pregunta (si no, 404). */
export async function verPersona(ex: Ejecutor, u: Usuario, id: number, permiso: 'personas.ver' | 'personas.editar' = 'personas.ver'): Promise<void> {
  exigir(u, 'personas.ver');
  if (!(await personas.puedeVer(ex, id, await alcance(ex, u, 'personas.ver')))) throw noExiste();
  if (permiso === 'personas.editar' && (!tienePermiso(u, 'personas.editar') || !(await personas.puedeVer(ex, id, await alcance(ex, u, 'personas.editar'))))) throw prohibido();
}

export async function listar(u: Usuario, f: { q: string | null; responsableId: number | null; pagina: number }): Promise<{ filas: FilaPersona[]; total: number }> {
  exigir(u, 'personas.ver');
  const db = pool();
  return personas.listar(db, f, await alcance(db, u, 'personas.ver'));
}


export async function ficha(u: Usuario, id: number): Promise<Ficha> {
  const db = pool();
  await verPersona(db, u, id);
  const [persona, ops, interacciones, consultas, tareas, props, embudos, motivos, equipo, sla, tipos, amenities] = await Promise.all([
    personas.porId(db, id),
    repo.dePersona(db, id),
    repo.interaccionesDePersona(db, id),
    repo.consultasDePersona(db, id),
    repo.tareasDePersona(db, id),
    tienePermiso(u, 'propiedades.ver') ? personas.propiedadesDe(db, id) : Promise.resolve([]),
    repo.embudos(db),
    motivosPerdida(db),
    repo.agentes(db),
    minutosSla(db),
    maestros.tipos(db),
    maestros.amenities(db),
  ]);
  if (!persona) throw noExiste();
  // Solo las oportunidades que entran en el alcance de quien mira.
  const visibles: typeof ops = [];
  for (const o of ops) {
    if (await conAcceso(db, u, o.id).then(() => true, () => false)) visibles.push(o);
  }
  const [busquedas, enviadas, susVisitas, susTasaciones, coincidencias] = await Promise.all([
    repo.busquedasDe(
      db,
      visibles.map((o) => o.id),
    ),
    agendaRepo.enviadasDe(
      db,
      visibles.map((o) => o.id),
    ),
    visitas.dePersona(db, u, id),
    tasacionesRepo.deOportunidades(
      db,
      visibles.filter((o) => o.embudo === 'captacion').map((o) => o.id),
    ),
    // Matching: las propiedades publicadas que coinciden con lo que busca (solo demanda abierta).
    coincidenciasDe(visibles.filter((o) => o.embudo === 'demanda' && !o.cerradaEn).map((o) => o.id)),
  ]);
  const conVisitas = tienePermiso(u, 'visitas.gestionar');
  const oportunidades = await Promise.all(
    visibles.map(async (o) => {
      const b = (await repo.base(db, o.id))!;
      const embudo = embudos.find((e) => e.id === b.embudoId)!;
      const etapa = embudo.etapas.find((e) => e.id === o.etapaId) ?? (await repo.etapa(db, o.etapaId))!;
      return {
        ...aTarjeta(o, busquedas.get(o.id), sla),
        embudo: o.embudo,
        etapa,
        motivoPerdida: o.motivoPerdida,
        detallePerdida: o.detallePerdida,
        primerContactoEn: o.primerContactoEn?.toISOString() ?? null,
        cerradaEn: o.cerradaEn?.toISOString() ?? null,
        busquedaActiva: busquedas.get(o.id) ?? null,
        puede: await puedeSobre(db, u, b),
        historial: await repo.historial(db, o.id),
        enviadas: enviadas.get(o.id) ?? [],
        tasacion: susTasaciones.get(o.id) ?? null,
        coincidencias: coincidencias.get(o.id) ?? [],
      };
    }),
  );
  const idsVisibles = new Set(oportunidades.map((o) => o.id));
  const editar = tienePermiso(u, 'personas.editar') && (await personas.puedeVer(db, id, await alcance(db, u, 'personas.editar').catch(() => ({ tipo: 'propios', usuarioId: -1 }) as const)));
  return {
    persona,
    oportunidades,
    // De otras oportunidades fuera del alcance se muestran solo las interacciones sin oportunidad.
    interacciones: interacciones.filter((i) => i.oportunidadId === null || idsVisibles.has(i.oportunidadId)),
    consultas: consultas.filter((c) => c.oportunidadId === null || idsVisibles.has(c.oportunidadId)),
    tareas: tareas.filter((t) => t.oportunidadId === null || idsVisibles.has(t.oportunidadId) || t.responsable.id === u.id),
    visitas: susVisitas,
    propiedades: props,
    embudos,
    motivos,
    equipo: equipo.map(({ id: i, nombre }) => ({ id: i, nombre })),
    tipos: tipos.filter((t) => t.activo).map(({ id: i, nombre }) => ({ id: i, nombre })),
    amenities: amenities.filter((a) => a.activo && a.esFiltro).map(({ clave, nombre }) => ({ clave, nombre })),
    agenda: conVisitas
      ? {
          equipo: (await agendaRepo.agentesAgenda(db)).map(({ id: i, nombre }) => ({ id: i, nombre })),
          motivos: await agendaRepo.motivosCancelacion(db),
          duracionMin: await parametros.leer(db, visitas.PARAM.duracion, 45),
        }
      : null,
    tasacion:
      tienePermiso(u, 'oportunidades.editar') && visibles.some((o) => o.embudo === 'captacion')
        ? { tasadores: await tasadores(), duracionMin: await duracionPorDefecto(db), gestiona: tienePermiso(u, 'tasaciones.gestionar') }
        : null,
    puede: { editar, registrar: editar || oportunidades.some((o) => o.puede.editar), tareaParaOtros: tienePermiso(u, 'oportunidades.asignar'), visitas: conVisitas },
  };
}

function normalizar(d: DatosPersona): DatosPersona & { telefonoClave: string | null } {
  const email = d.email?.trim().toLowerCase() || null;
  const telefono = d.telefono?.trim() || null;
  const telefonoClave = claveTelefono(telefono);
  if (telefono && !telefonoClave) throw new ErrorApp(400, 'telefono_invalido', 'El teléfono no es válido (ejemplo: 221 444-5566 o +54 9 11 2345-6789).');
  return { ...d, nombre: d.nombre.trim(), apellido: d.apellido?.trim() || null, email, telefono, telefonoClave };
}

async function validarResponsable(ex: Ejecutor, u: Usuario, responsableId: number | null, antes: number | null) {
  if (responsableId === antes || responsableId === null) return;
  if (!(await repo.agentes(ex)).some((a) => a.id === responsableId)) throw new ErrorApp(400, 'responsable_invalido', 'El responsable tiene que ser alguien activo del equipo.');
  if (alcanceDe(u, 'personas.editar') === 'propios' && responsableId !== u.id) throw new ErrorApp(403, 'responsable_ajeno', 'Solo podés quedar vos como responsable.');
}

/** Alta a mano. Si ya hay una persona con ese correo o teléfono, no se duplica: se avisa cuál es. */
export async function crear(u: Usuario, d: DatosPersona, ip: string | null): Promise<{ id: number }> {
  exigir(u, 'personas.editar');
  const n = normalizar(d);
  if (!n.email && !n.telefonoClave) throw new ErrorApp(400, 'sin_contacto', 'Cargá al menos un correo o un teléfono.');
  return enTransaccion(async (cx) => {
    const otra = await personas.otraCon(cx, null, n.email, n.telefonoClave);
    if (otra) throw new ErrorApp(409, 'persona_existente', `Ya existe ${otra.nombre} con ese correo o teléfono (#${otra.id}).`);
    const responsableId = n.responsableId ?? u.id;
    await validarResponsable(cx, u, responsableId, null);
    const id = await personas.crear(cx, { ...n, responsableId, sucursalId: await propiedades.sucursalDe(cx, u.id), creadoPor: u.id });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'personas.creada', entidad: 'personas', entidadId: id, ip });
    return { id };
  });
}

export async function editar(u: Usuario, id: number, d: DatosPersona, ip: string | null): Promise<void> {
  const n = normalizar(d);
  await enTransaccion(async (cx) => {
    await verPersona(cx, u, id, 'personas.editar');
    const antes = (await personas.basePorId(cx, id, true))!;
    if (!n.email && !n.telefonoClave) throw new ErrorApp(400, 'sin_contacto', 'La persona tiene que tener al menos un correo o un teléfono.');
    const otra = await personas.otraCon(cx, id, n.email, n.telefonoClave);
    if (otra) throw new ErrorApp(409, 'persona_existente', `Ese correo o teléfono ya es de ${otra.nombre} (#${otra.id}). La fusión de duplicados llega en la Fase 3.`);
    await validarResponsable(cx, u, n.responsableId, antes.responsableId);
    await personas.editar(cx, id, n);
    await auditoria.registrar(cx, {
      usuarioId: u.id,
      accion: 'personas.editada',
      entidad: 'personas',
      entidadId: id,
      antes: { email: antes.email, telefono: antes.telefono, responsableId: antes.responsableId },
      despues: { email: n.email, telefono: n.telefono, responsableId: n.responsableId },
      ip,
    });
  });
}

/** Búsqueda rápida para elegir una persona existente (diálogo "+ Oportunidad"). */
export async function buscar(u: Usuario, q: string): Promise<{ id: number; nombre: string; detalle: string }[]> {
  const t = q.trim();
  if (t.length < 2) return [];
  const { filas } = await listar(u, { q: t.slice(0, 80), responsableId: null, pagina: 1 });
  return filas.slice(0, 10).map((p) => ({ id: p.id, nombre: p.apellido ? `${p.nombre} ${p.apellido}` : p.nombre, detalle: [p.email, p.telefono].filter(Boolean).join(' · ') }));
}

/** Llamada, WhatsApp, correo, reunión o nota que registra el equipo. Un contacto cumple el SLA. */
export async function registrarInteraccion(
  u: Usuario,
  personaId: number,
  d: { tipo: TipoInteraccion; direccion: Direccion; resumen: string; oportunidadId: number | null; ocurrioEn: string | null },
  ip: string | null,
): Promise<{ id: number }> {
  return enTransaccion(async (cx) => {
    await verPersona(cx, u, personaId);
    if (d.oportunidadId) {
      const o = await conAcceso(cx, u, d.oportunidadId, 'oportunidades.editar', true);
      if (o.personaId !== personaId) throw new ErrorApp(400, 'oportunidad_ajena', 'Esa oportunidad es de otra persona.');
    } else if (!tienePermiso(u, 'personas.editar')) {
      throw prohibido();
    }
    const ocurrio = d.ocurrioEn ? new Date(d.ocurrioEn) : new Date();
    if (ocurrio.getTime() > Date.now() + 5 * 60_000) throw new ErrorApp(400, 'fecha_futura', 'La fecha no puede ser futura.');
    const id = (await repo.crearInteraccion(cx, { personaId, oportunidadId: d.oportunidadId, propiedadId: null, tipo: d.tipo, direccion: d.direccion, resumen: d.resumen, usuarioId: u.id, ocurrioEn: ocurrio }))!;
    await cuentaContacto(cx, d.oportunidadId, d.tipo, d.direccion);
    if (d.oportunidadId) await repo.tocar(cx, d.oportunidadId);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'personas.interaccion', entidad: 'personas', entidadId: personaId, detalle: { interaccionId: id, tipo: d.tipo, oportunidadId: d.oportunidadId }, ip });
    return { id };
  });
}

/** Equipo para elegir responsable (personas activas que pueden atender oportunidades). */
export async function equipo(u: Usuario): Promise<{ id: number; nombre: string }[]> {
  exigir(u, 'personas.ver');
  return (await repo.agentes(pool())).map(({ id, nombre }) => ({ id, nombre }));
}

export type { Ficha };
