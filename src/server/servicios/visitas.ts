import 'server-only';
import { createHmac } from 'node:crypto';
import type { PoolConnection } from 'mysql2/promise';
import {
  admiteResultado,
  cuandoLargo,
  diasDeSemana,
  esFecha,
  estaActiva,
  fechaAr,
  horaAr,
  instanteAr,
  lunesDe,
  NOMBRE_INTERES,
  sumarDias,
  type DatosAgenda,
  type Visita,
  type VisitaPublica,
} from '@/dominio/agenda';
import { alcanceDe, tienePermiso } from '@/dominio/permisos';
import { config } from '../config';
import { enTransaccion, pool } from '../db';
import * as repo from '../repos/agenda';
import * as tasacionesRepo from '../repos/tasaciones';
import * as auditoria from '../repos/auditoria';
import * as crmRepo from '../repos/crm';
import * as parametros from '../repos/parametros';
import * as personasRepo from '../repos/personas';
import * as propiedades from '../repos/propiedades';
import type { Ejecutor } from '../repos/tipos';
import { hashToken } from '../seguridad/azar';
import { exigir } from './acceso';
import type { Contexto } from './auth';
import { encolarCorreo } from './correo';
import { marcarContacto } from './crm';
import { ErrorApp, prohibido } from './errores';
import { conAcceso } from './oportunidades';
import { verPersona } from './personas';
import type { Usuario } from './sesion';

// Agenda de visitas (M4). El agente agenda, confirma, reprograma, cancela y carga la devolución de
// sus visitas; gerencia, las de todos. Una persona del equipo no puede tener dos visitas que se
// pisen (se controla en la transacción, con la fila del agente bloqueada). El interesado recibe un
// enlace para confirmar o cancelar sin registrarse, y un recordatorio el día anterior (worker).

export const PARAM = {
  duracion: 'agenda.duracion_visita_min',
  recordatorioHoras: 'agenda.recordatorio_horas',
} as const;

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa visita.');
const hash = (token: string) => hashToken(token, config().JWT_REFRESH_SECRET);
const base = () => config().APP_URL?.replace(/\/$/, '') ?? null;

async function alcance(ex: Ejecutor, u: Usuario): Promise<repo.AlcanceAgenda> {
  const a = alcanceDe(u, 'visitas.gestionar');
  if (!a) throw prohibido();
  if (a === 'todos') return { tipo: 'todos' };
  if (a === 'sucursal') return { tipo: 'sucursal', sucursalId: await propiedades.sucursalDe(ex, u.id) };
  return { tipo: 'propios', usuarioId: u.id };
}

const cubre = (a: repo.AlcanceAgenda, v: Pick<repo.VisitaBase, 'agenteId' | 'creadoPor' | 'agenteSucursalId'>) =>
  a.tipo === 'todos' || (a.tipo === 'sucursal' ? v.agenteSucursalId === a.sucursalId : v.agenteId === a.usuarioId || v.creadoPor === a.usuarioId);

async function visitaConAcceso(cx: PoolConnection, u: Usuario, id: number): Promise<repo.VisitaBase> {
  exigir(u, 'visitas.gestionar');
  const v = await repo.base(cx, id, true);
  if (!v || !cubre(await alcance(cx, u), v)) throw noExiste();
  return v;
}

/** El agente de la visita: quien agenda, u otra persona del equipo si puede asignar. */
async function elegirAgente(ex: Ejecutor, u: Usuario, agenteId: number | null): Promise<number> {
  const id = agenteId ?? u.id;
  if (id !== u.id && !tienePermiso(u, 'oportunidades.asignar')) throw new ErrorApp(403, 'agente_ajeno', 'Solo podés agendar visitas para vos.');
  if (!(await repo.agentesAgenda(ex)).some((a) => a.id === id)) throw new ErrorApp(400, 'agente_invalido', 'La visita tiene que quedar a cargo de alguien activo del equipo que haga visitas.');
  return id;
}

function franja(d: { fecha: string; hora: string; duracionMin: number }): { inicio: Date; fin: Date } {
  if (!esFecha(d.fecha)) throw new ErrorApp(400, 'fecha_invalida', 'La fecha no es válida.');
  const inicio = instanteAr(d.fecha, d.hora);
  return { inicio, fin: new Date(inicio.getTime() + d.duracionMin * 60_000) };
}

/** Sin superposición con otra visita activa del agente (409 con el detalle). */
async function sinConflicto(cx: PoolConnection, agenteId: number, inicio: Date, fin: Date, salvo: number | null): Promise<void> {
  await repo.bloquearAgente(cx, agenteId);
  const otra = await repo.superpuesta(cx, agenteId, inicio, fin, salvo);
  if (otra) {
    throw new ErrorApp(409, 'conflicto_horario', `Se pisa con la visita de ${otra.persona} a ${otra.codigo} (${horaAr(otra.inicio)} a ${horaAr(otra.fin)}). Elegí otro horario.`);
  }
  const tasacion = await tasacionesRepo.superpuesta(cx, agenteId, inicio, fin, null);
  if (tasacion) throw new ErrorApp(409, 'conflicto_horario', `Se pisa con la tasación de ${tasacion.codigo} (${horaAr(tasacion.inicio)} a ${horaAr(tasacion.fin)}). Elegí otro horario.`);
}

/**
 * Enlace del interesado: el token se deriva (HMAC) del id y del vencimiento, así el recordatorio
 * repite el mismo enlace del primer correo. En la base solo queda su hash. Reprogramar cambia el
 * vencimiento: el enlace viejo deja de servir.
 */
function tokenDe(id: number, vence: Date): string {
  return createHmac('sha256', config().JWT_REFRESH_SECRET).update(`visita:${id}:${vence.getTime()}`).digest('base64url');
}
const venceEnlace = (fin: Date) => new Date(fin.getTime() + 86_400_000);

async function fijarEnlace(cx: PoolConnection, id: number, fin: Date): Promise<string> {
  const vence = venceEnlace(fin);
  const token = tokenDe(id, vence);
  await repo.fijarToken(cx, id, hash(token), vence);
  return token;
}

async function avisarInteresado(cx: PoolConnection, visitaId: number, plantilla: 'visitas.confirmar' | 'visitas.recordatorio' | 'visitas.cancelada', token: string | null): Promise<boolean> {
  const v = await repo.porId(cx, visitaId);
  const raiz = base();
  if (!v?.persona.email || !raiz) return false;
  const variables: Record<string, string> = {
    nombre: v.persona.nombre.split(' ')[0]!,
    agente: v.agente.nombre,
    propiedad: v.propiedad.codigo,
    zona: v.propiedad.zona,
    cuando: cuandoLargo(new Date(v.inicio)),
  };
  if (token) variables.enlace = `${raiz}/visita/${token}`;
  await encolarCorreo(cx, { plantilla, destinatario: v.persona.email, variables, personaId: v.persona.id, entidad: 'visita', entidadId: v.id });
  return true;
}

/** Si la oportunidad de demanda está en una etapa anterior, la pasa a la etapa de la visita. */
async function avanzarEtapa(cx: PoolConnection, oportunidadId: number | null, clave: 'visita_programada' | 'visita_realizada', usuarioId: number | null): Promise<void> {
  if (!oportunidadId) return;
  const o = await crmRepo.base(cx, oportunidadId, true);
  if (!o || o.embudo !== 'demanda' || o.resultado !== 'abierta') return;
  const embudo = (await crmRepo.embudos(cx)).find((e) => e.id === o.embudoId);
  const actual = embudo?.etapas.find((e) => e.id === o.etapaId);
  const destino = embudo?.etapas.find((e) => e.clave === clave);
  if (!actual || !destino || actual.orden >= destino.orden) return;
  await crmRepo.cambiarEtapa(cx, o.id, { etapaId: destino.id, cerrada: false, motivoId: null, detalle: null });
  await crmRepo.registrarCambio(cx, { oportunidadId: o.id, tipo: 'etapa', etapaAnterior: o.etapaId, etapaNueva: destino.id, usuarioId });
}

const fechaHora = (d: Date) => `${fechaAr(d).split('-').reverse().join('/')} ${horaAr(d)}`;

// ── Pantallas ────────────────────────────────────────────────────────────────

function conPuede(a: repo.AlcanceAgenda, v: Omit<Visita, 'puede'> & { base: repo.VisitaBase }): Visita {
  const { base: b, ...resto } = v;
  return { ...resto, puede: { gestionar: cubre(a, b) } };
}

/** La semana (lunes a domingo) que contiene la fecha pedida, de un agente o de todo el alcance. */
export async function agenda(u: Usuario, f: { desde?: string | null; agenteId?: number | null }): Promise<DatosAgenda> {
  exigir(u, 'visitas.gestionar');
  const db = pool();
  const a = await alcance(db, u);
  const lunes = lunesDe(esFecha(f.desde) ? f.desde : fechaAr(new Date()));
  const domingo = diasDeSemana(lunes)[6]!;
  const verTodos = a.tipo !== 'propios';
  const agenteId = verTodos ? (f.agenteId ?? null) : null;
  const desde = instanteAr(lunes, '00:00');
  const hasta = instanteAr(sumarDias(domingo, 1), '00:00');
  const alcanceTasaciones = a.tipo === 'propios' ? { tipo: 'usuarios' as const, ids: [u.id] } : a;
  const [visitas, tasaciones, equipo, motivos, duracionMin] = await Promise.all([
    repo.entre(db, desde, hasta, a, agenteId),
    tasacionesRepo.entre(db, desde, hasta, alcanceTasaciones, agenteId),
    repo.agentesAgenda(db),
    repo.motivosCancelacion(db),
    parametros.leer(db, PARAM.duracion, 45),
  ]);
  return {
    desde: lunes,
    hasta: domingo,
    visitas: visitas.map((v) => conPuede(a, v)),
    tasaciones,
    equipo: equipo.map(({ id, nombre }) => ({ id, nombre })),
    motivos,
    agenteId,
    duracionMin,
    puede: { verTodos, paraOtros: tienePermiso(u, 'oportunidades.asignar'), tasaciones: tienePermiso(u, 'tasaciones.gestionar') },
  };
}

/** Visitas de la persona para su ficha (las ve quien ve la persona; las gestiona según su alcance). */
export async function dePersona(ex: Ejecutor, u: Usuario, personaId: number): Promise<Visita[]> {
  if (!tienePermiso(u, 'visitas.gestionar')) return [];
  const a = await alcance(ex, u);
  return (await repo.dePersona(ex, personaId)).map((v) => conPuede(a, v));
}

/** Para el panel: las de hoy y las que terminaron sin devolución. */
export async function resumenHoy(u: Usuario): Promise<{ hoy: Visita[]; sinDevolucion: Visita[] } | null> {
  if (!tienePermiso(u, 'visitas.gestionar')) return null;
  const db = pool();
  const a = await alcance(db, u);
  const hoy = fechaAr(new Date());
  const propias: repo.AlcanceAgenda = a.tipo === 'propios' ? a : { tipo: 'propios', usuarioId: u.id };
  const [deHoy, sin] = await Promise.all([repo.entre(db, instanteAr(hoy, '00:00'), instanteAr(sumarDias(hoy, 1), '00:00'), propias, null), repo.sinDevolucion(db, a, new Date())]);
  return { hoy: deHoy.filter((v) => v.estado !== 'cancelada').map((v) => conPuede(a, v)), sinDevolucion: sin.map((v) => conPuede(a, v)) };
}

/** Propiedades para elegir al agendar (la dirección exacta la ve el equipo, no el interesado). */
export async function propiedadesParaVisita(u: Usuario, q: string): Promise<{ id: number; titulo: string; detalle: string }[]> {
  exigir(u, 'visitas.gestionar');
  const t = q.trim();
  return t.length < 2 ? [] : repo.buscarVisitables(pool(), t);
}

// ── Acciones del equipo ──────────────────────────────────────────────────────

export interface DatosNuevaVisita {
  personaId: number;
  oportunidadId: number | null;
  propiedadId: number;
  agenteId: number | null;
  fecha: string;
  hora: string;
  duracionMin: number;
  confirmada: boolean;
  avisar: boolean;
  nota: string | null;
}

export async function agendar(u: Usuario, d: DatosNuevaVisita, ip: string | null): Promise<{ id: number; correo: boolean }> {
  exigir(u, 'visitas.gestionar');
  const { inicio, fin } = franja(d);
  if (inicio.getTime() < Date.now() - 5 * 60_000) throw new ErrorApp(400, 'en_el_pasado', 'La visita tiene que ser a futuro.');
  return enTransaccion(async (cx) => {
    await verPersona(cx, u, d.personaId);
    let oportunidadId = d.oportunidadId;
    if (oportunidadId) {
      const o = await conAcceso(cx, u, oportunidadId);
      if (o.personaId !== d.personaId) throw new ErrorApp(400, 'oportunidad_ajena', 'Esa oportunidad es de otra persona.');
    } else {
      // Sin oportunidad elegida: la abierta de demanda, si hay una.
      const demanda = await crmRepo.embudoPorClave(cx, 'demanda');
      oportunidadId = demanda ? ((await crmRepo.abiertaDe(cx, d.personaId, demanda.id))?.id ?? null) : null;
    }
    const propiedad = await repo.propiedadVisitable(cx, d.propiedadId);
    if (!propiedad) throw new ErrorApp(400, 'propiedad_invalida', 'Esa propiedad no existe o no está disponible para visitar.');
    const agenteId = await elegirAgente(cx, u, d.agenteId);
    await sinConflicto(cx, agenteId, inicio, fin, null);

    const persona = await personasRepo.basePorId(cx, d.personaId, false);
    const conEnlace = d.avisar && !!persona?.email && !!base();
    const id = await repo.crear(cx, {
      propiedadId: propiedad.id,
      personaId: d.personaId,
      oportunidadId,
      agenteId,
      inicio,
      fin,
      estado: d.confirmada ? 'confirmada' : 'solicitada',
      creadoPor: u.id,
      notaInterna: d.nota,
    });
    // Confirmada por teléfono: no hace falta pedir confirmación; el recordatorio igual lleva el enlace.
    const token = conEnlace ? await fijarEnlace(cx, id, fin) : null;
    const correo = token && !d.confirmada ? await avisarInteresado(cx, id, 'visitas.confirmar', token) : false;
    await crmRepo.crearInteraccion(cx, {
      personaId: d.personaId,
      oportunidadId,
      propiedadId: propiedad.id,
      tipo: 'visita',
      direccion: 'saliente',
      resumen: `Visita agendada a ${propiedad.codigo} para el ${fechaHora(inicio)}${d.confirmada ? ' (confirmada)' : correo ? ': se le pidió confirmar por correo' : ''}.`,
      usuarioId: u.id,
    });
    if (oportunidadId) {
      await marcarContacto(cx, oportunidadId);
      await crmRepo.tocar(cx, oportunidadId);
      await avanzarEtapa(cx, oportunidadId, 'visita_programada', u.id);
    }
    if (agenteId !== u.id) {
      await crmRepo.notificar(cx, [agenteId], { tipo: 'agenda.visita', titulo: `Visita nueva: ${propiedad.codigo} el ${fechaHora(inicio)}`, cuerpo: `Te la agendó ${u.nombre}.`, enlace: `/agenda?desde=${fechaAr(inicio)}` });
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'visitas.agendada', entidad: 'visitas', entidadId: id, despues: { propiedadId: propiedad.id, personaId: d.personaId, agenteId, inicio }, ip });
    return { id, correo };
  });
}

export type AccionVisita =
  | { accion: 'confirmar' }
  | { accion: 'cancelar'; motivoId: number; nota: string | null; avisar: boolean }
  | { accion: 'reprogramar'; fecha: string; hora: string; duracionMin: number; agenteId: number | null; avisar: boolean }
  | { accion: 'resultado'; estado: 'realizada' | 'ausente'; interes: number | null; notaInterna: string | null; devolucion: string | null; mostrarAlDueno?: boolean };

export async function actuar(u: Usuario, id: number, a: AccionVisita, ip: string | null): Promise<{ correo: boolean }> {
  return enTransaccion(async (cx) => {
    const v = await visitaConAcceso(cx, u, id);
    const detalle = (await repo.porId(cx, id))!;
    let correo = false;
    let resumen: string;
    if (a.accion === 'resultado') {
      if (!admiteResultado({ estado: v.estado, inicio: v.inicio.toISOString() })) {
        throw new ErrorApp(409, 'sin_resultado', estaActiva(v) ? 'La devolución se carga cuando la visita ya empezó.' : 'Esta visita ya tiene resultado o está cancelada.');
      }
      await repo.guardarResultado(cx, id, { estado: a.estado, interes: a.estado === 'realizada' ? a.interes : null, notaInterna: a.notaInterna, devolucion: a.estado === 'realizada' ? a.devolucion : null, visible: a.estado === 'realizada' && a.devolucion !== null && a.mostrarAlDueno !== false });
      resumen =
        a.estado === 'realizada'
          ? `Visitó ${detalle.propiedad.codigo}. Interés: ${NOMBRE_INTERES[a.interes!]?.toLowerCase()} (${a.interes}/5).${a.notaInterna ? ` ${a.notaInterna}` : ''}`
          : `No vino a la visita a ${detalle.propiedad.codigo}.${a.notaInterna ? ` ${a.notaInterna}` : ''}`;
      if (a.estado === 'realizada') await avanzarEtapa(cx, v.oportunidadId, 'visita_realizada', u.id);
    } else {
      if (!estaActiva(v)) throw new ErrorApp(409, 'visita_cerrada', 'Esta visita ya tiene resultado o está cancelada.');
      if (a.accion === 'confirmar') {
        if (v.estado === 'confirmada') return { correo: false };
        await repo.confirmar(cx, id);
        resumen = `Confirmó la visita a ${detalle.propiedad.codigo} del ${fechaHora(v.inicio)}.`;
      } else if (a.accion === 'cancelar') {
        if (!(await repo.motivoValido(cx, a.motivoId))) throw new ErrorApp(400, 'motivo_invalido', 'Elegí un motivo de la lista.');
        await repo.cancelar(cx, id, { motivoId: a.motivoId, por: 'equipo', nota: a.nota });
        if (a.avisar && v.inicio > new Date()) correo = await avisarInteresado(cx, id, 'visitas.cancelada', null);
        resumen = `Se canceló la visita a ${detalle.propiedad.codigo} del ${fechaHora(v.inicio)}.${a.nota ? ` ${a.nota}` : ''}`;
      } else {
        const { inicio, fin } = franja(a);
        if (inicio.getTime() < Date.now() - 5 * 60_000) throw new ErrorApp(400, 'en_el_pasado', 'La visita tiene que ser a futuro.');
        const agenteId = a.agenteId && a.agenteId !== v.agenteId ? await elegirAgente(cx, u, a.agenteId) : v.agenteId;
        await sinConflicto(cx, agenteId, inicio, fin, id);
        await repo.reprogramar(cx, id, { inicio, fin, agenteId });
        if (detalle.persona.email && base()) {
          const token = await fijarEnlace(cx, id, fin);
          if (a.avisar) correo = await avisarInteresado(cx, id, 'visitas.confirmar', token);
        }
        if (agenteId !== v.agenteId) {
          await crmRepo.notificar(cx, [agenteId], { tipo: 'agenda.visita', titulo: `Visita nueva: ${detalle.propiedad.codigo} el ${fechaHora(inicio)}`, cuerpo: `Te la pasó ${u.nombre}.`, enlace: `/agenda?desde=${fechaAr(inicio)}` });
        }
        resumen = `Visita a ${detalle.propiedad.codigo} reprogramada del ${fechaHora(v.inicio)} al ${fechaHora(inicio)}.`;
      }
    }
    await crmRepo.crearInteraccion(cx, { personaId: v.personaId, oportunidadId: v.oportunidadId, propiedadId: v.propiedadId, tipo: 'visita', direccion: 'interna', resumen, usuarioId: u.id });
    if (v.oportunidadId) await crmRepo.tocar(cx, v.oportunidadId);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: `visitas.${a.accion}`, entidad: 'visitas', entidadId: id, antes: { estado: v.estado, inicio: v.inicio }, despues: a, ip });
    return { correo };
  });
}

// ── Enlace del interesado (sin sesión) ───────────────────────────────────────


function aPublica(v: Omit<Visita, 'puede'>): VisitaPublica {
  return {
    estado: v.estado,
    cuando: cuandoLargo(new Date(v.inicio)),
    propiedad: { codigo: v.propiedad.codigo, titulo: v.propiedad.titulo, zona: v.propiedad.zona },
    direccion: v.estado === 'confirmada' ? v.propiedad.direccion : null,
    agente: v.agente.nombre,
    nombre: v.persona.nombre.split(' ')[0]!,
    puedeResponder: estaActiva(v) && new Date(v.inicio) > new Date(),
  };
}

const tokenValido = (t: string) => /^[A-Za-z0-9_-]{43}$/.test(t);

export async function verPorEnlace(token: string): Promise<VisitaPublica | null> {
  if (!tokenValido(token)) return null;
  const v = await repo.porToken(pool(), hash(token));
  return v ? aPublica(v) : null;
}

export async function responder(token: string, accion: 'confirmar' | 'cancelar', ctx: Contexto): Promise<VisitaPublica> {
  const enlaceInvalido = () => new ErrorApp(404, 'enlace_invalido', 'El enlace no es válido o ya venció.');
  if (!tokenValido(token)) throw enlaceInvalido();
  return enTransaccion(async (cx) => {
    const v = await repo.porToken(cx, hash(token), true);
    if (!v) throw enlaceInvalido();
    if (!estaActiva(v) || new Date(v.inicio) <= new Date()) throw new ErrorApp(409, 'visita_cerrada', 'Esta visita ya no se puede modificar. Si necesitás algo, comunicate con la inmobiliaria.');
    if (accion === 'confirmar' && v.estado === 'confirmada') return aPublica(v);
    const persona = v.persona.nombre;
    if (accion === 'confirmar') {
      await repo.confirmar(cx, v.id);
    } else {
      const motivo = (await repo.motivosCancelacion(cx)).find((m) => /interesad/i.test(m.nombre));
      await repo.cancelar(cx, v.id, { motivoId: motivo?.id ?? null, por: 'interesado', nota: null });
    }
    const quien = `${persona} ${accion === 'confirmar' ? 'confirmó' : 'canceló'} la visita a ${v.propiedad.codigo} del ${fechaHora(new Date(v.inicio))}`;
    await crmRepo.crearInteraccion(cx, { personaId: v.persona.id, oportunidadId: v.oportunidadId, propiedadId: v.propiedad.id, tipo: 'visita', direccion: 'entrante', resumen: `${quien} desde el enlace.`, usuarioId: null });
    await crmRepo.notificar(cx, [v.agente.id], { tipo: `agenda.${accion}`, titulo: quien, cuerpo: null, enlace: `/agenda?desde=${fechaAr(new Date(v.inicio))}` });
    await auditoria.registrar(cx, { usuarioId: null, accion: `visitas.${accion}_interesado`, entidad: 'visitas', entidadId: v.id, ip: ctx.ip });
    return aPublica((await repo.porId(cx, v.id))!);
  });
}

// ── Worker ───────────────────────────────────────────────────────────────────

/** Recordatorio por correo al interesado (una vez por visita), con el enlace para avisar si no va. */
export async function recordarVisitas(): Promise<number> {
  const db = pool();
  const horas = await parametros.leer(db, PARAM.recordatorioHoras, 24);
  if (horas <= 0 || !base()) return 0;
  let n = 0;
  for (const id of await repo.paraRecordar(db, horas)) {
    const hecho = await enTransaccion(async (cx) => {
      const v = await repo.base(cx, id, true);
      if (!v || !estaActiva(v) || v.recordatorioEnviadoEn || !(await repo.marcarRecordada(cx, id))) return false;
      const detalle = (await repo.porId(cx, id))!;
      if (!detalle.persona.email) return true;
      const token = v.tokenVence ? tokenDe(id, v.tokenVence) : await fijarEnlace(cx, id, v.fin);
      return avisarInteresado(cx, id, 'visitas.recordatorio', token);
    });
    if (hecho) n++;
  }
  return n;
}

