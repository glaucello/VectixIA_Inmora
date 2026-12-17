import 'server-only';
import type { ResumenPanel, Tablero } from '@/dominio/crm';
import {
  cuentaComoContacto,
  estadoSla,
  nombreCorto,
  OPERACIONES_DE,
  resumenBusqueda,
  type BusquedaActiva,
  type Canal,
  type ClaveEmbudo,
  type OperacionOportunidad,
  type TarjetaOportunidad,
  type TipoConsulta,
} from '@/dominio/crm';
import { alcanceDe, tienePermiso, type Permiso } from '@/dominio/permisos';
import type { Moneda } from '@/dominio/propiedades';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/crm';
import * as tasacionesRepo from '../repos/tasaciones';
import * as propiedades from '../repos/propiedades';
import { filas as filasSql, type Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { marcarContacto, minutosSla, procesarConsulta } from './crm';
import { calcularBusqueda } from './matching';
import { ErrorApp, prohibido } from './errores';
import type { Usuario } from './sesion';

// Tablero de los embudos de Demanda y Captación y acciones sobre una oportunidad. El agente ve y
// mueve las suyas; gerencia, las de todos. Reasignar tiene permiso propio.

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa oportunidad.');

export async function alcance(ex: Ejecutor, u: Usuario, permiso: Permiso): Promise<repo.AlcanceOportunidades> {
  const a = alcanceDe(u, permiso);
  if (!a) throw prohibido();
  if (a === 'todos') return { tipo: 'todos' };
  if (a === 'sucursal') return { tipo: 'sucursal', sucursalId: await propiedades.sucursalDe(ex, u.id) };
  return { tipo: 'propios', usuarioId: u.id };
}

const cubre = (a: repo.AlcanceOportunidades, o: Pick<repo.OportunidadBase, 'responsableId' | 'creadoPor' | 'sucursalId'>) =>
  a.tipo === 'todos' || (a.tipo === 'sucursal' ? o.sucursalId === a.sucursalId : o.responsableId === a.usuarioId || o.creadoPor === a.usuarioId);

/** La oportunidad existe y entra en el alcance para verla (404) y, si se pide, para el permiso (403). */
export async function conAcceso(ex: Ejecutor, u: Usuario, id: number, permiso?: Permiso, paraActualizar = false): Promise<repo.OportunidadBase> {
  exigir(u, 'oportunidades.ver');
  const o = await repo.base(ex, id, paraActualizar);
  if (!o || !cubre(await alcance(ex, u, 'oportunidades.ver'), o)) throw noExiste();
  if (permiso && (!tienePermiso(u, permiso) || !cubre(await alcance(ex, u, permiso), o))) throw prohibido();
  return o;
}

export async function puedeSobre(ex: Ejecutor, u: Usuario, o: Pick<repo.OportunidadBase, 'responsableId' | 'creadoPor' | 'sucursalId'>): Promise<{ editar: boolean; asignar: boolean }> {
  const p = async (permiso: Permiso) => tienePermiso(u, permiso) && cubre(await alcance(ex, u, permiso), o);
  return { editar: await p('oportunidades.editar'), asignar: await p('oportunidades.asignar') };
}

/** Tarjeta con el SLA y lo que busca, lista para la pantalla. */
export function aTarjeta(f: repo.FilaTarjeta, busqueda: BusquedaActiva | undefined, sla: number, ahora = new Date()): TarjetaOportunidad {
  return {
    id: f.id,
    persona: { id: f.personaId, nombre: f.apellido ? `${f.nombre} ${f.apellido}` : f.nombre, corto: nombreCorto(f) },
    operacion: f.operacion,
    etapaId: f.etapaId,
    propiedad: f.propiedad,
    responsable: f.responsable,
    titulo: f.titulo,
    busqueda: busqueda ? resumenBusqueda(busqueda) : null,
    monto: f.monto,
    moneda: f.moneda,
    proximaAccion: f.proximaAccion,
    proximaAccionEn: f.proximaAccionEn,
    canal: f.canal,
    sla: f.canal ? estadoSla(f, sla, ahora) : null,
    creadoEn: f.creadoEn.toISOString(),
    actualizadoEn: f.actualizadoEn.toISOString(),
  };
}


export async function tablero(u: Usuario, clave: ClaveEmbudo, f: { responsableId: number | null; operacion: OperacionOportunidad | null; q: string | null }): Promise<Tablero> {
  exigir(u, 'oportunidades.ver');
  const db = pool();
  const embudo = (await repo.embudos(db)).find((e) => e.clave === clave);
  if (!embudo) throw noExiste();
  const a = await alcance(db, u, 'oportunidades.ver');
  const operacion = f.operacion && OPERACIONES_DE[clave].includes(f.operacion) ? f.operacion : null;
  const [filas, equipo, motivos, sla] = await Promise.all([
    repo.tablero(db, embudo.id, { ...f, operacion, diasCerradas: 30 }, a),
    repo.agentes(db),
    motivosPerdida(db),
    minutosSla(db),
  ]);
  const busquedas = await repo.busquedasDe(
    db,
    filas.map((x) => x.id),
  );
  const ahora = new Date();
  const editar = tienePermiso(u, 'oportunidades.editar');
  return {
    embudo,
    tarjetas: filas.map((x) => aTarjeta(x, busquedas.get(x.id), sla, ahora)),
    equipo: equipo.map(({ id, nombre }) => ({ id, nombre })),
    motivos,
    slaMinutos: sla,
    puede: { crear: editar, editar, asignar: tienePermiso(u, 'oportunidades.asignar'), verTodos: a.tipo !== 'propios' },
  };
}

export async function motivosPerdida(ex: Ejecutor): Promise<{ id: number; nombre: string }[]> {
  return (await filasSql<{ id: number; nombre: string }>(ex, "SELECT id, nombre FROM motivos WHERE tipo = 'perdida_oportunidad' AND activo = 1 ORDER BY orden, nombre")).map((m) => ({ id: Number(m.id), nombre: m.nombre }));
}

/** Mover a otra etapa del mismo embudo. Perder pide motivo. Salir de la primera etapa cuenta como contacto. */
export async function mover(u: Usuario, id: number, d: { etapaId: number; motivoId: number | null; detalle: string | null }, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const o = await conAcceso(cx, u, id, 'oportunidades.editar', true);
    const nueva = await repo.etapa(cx, d.etapaId);
    if (!nueva || nueva.embudoId !== o.embudoId) throw new ErrorApp(400, 'etapa_invalida', 'Esa etapa no es de este embudo.');
    if (nueva.id === o.etapaId) return;
    // En captación, "Tasación agendada" y "Tasada" se apoyan en la tasación (bloque 8).
    if (nueva.clave === 'tasacion_agendada' && !(await tasacionesRepo.abiertaDe(cx, id)) && !(await tasacionesRepo.conValores(cx, id))) {
      throw new ErrorApp(409, 'falta_tasacion', 'Para pasar a "Tasación agendada", agendá la tasación desde la ficha de la persona: hacen falta el tipo y la dirección.');
    }
    if (nueva.clave === 'tasada' && !(await tasacionesRepo.conValores(cx, id))) {
      throw new ErrorApp(409, 'faltan_valores', 'Para pasar a "Tasada", cargá los valores de la tasación.');
    }
    if (nueva.resultado === 'perdida') {
      if (!d.motivoId || !(await motivosPerdida(cx)).some((m) => m.id === d.motivoId)) throw new ErrorApp(400, 'motivo_requerido', 'Elegí el motivo por el que se perdió.');
    }
    const anterior = (await repo.etapa(cx, o.etapaId))!;
    await repo.cambiarEtapa(cx, id, { etapaId: nueva.id, cerrada: nueva.resultado !== 'abierta', motivoId: nueva.resultado === 'perdida' ? d.motivoId : null, detalle: nueva.resultado === 'perdida' ? d.detalle : null });
    await repo.registrarCambio(cx, { oportunidadId: id, tipo: 'etapa', etapaAnterior: o.etapaId, etapaNueva: nueva.id, usuarioId: u.id });
    if (nueva.orden > anterior.orden || nueva.resultado !== 'abierta') await marcarContacto(cx, id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'oportunidades.etapa', entidad: 'oportunidades', entidadId: id, antes: { etapa: anterior.clave }, despues: { etapa: nueva.clave, motivoId: d.motivoId }, ip });
  });
}

export async function asignar(u: Usuario, id: number, responsableId: number | null, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const o = await conAcceso(cx, u, id, 'oportunidades.asignar', true);
    if (responsableId === o.responsableId) return;
    let sucursal: number | null = null;
    if (responsableId !== null) {
      const ag = (await repo.agentes(cx)).find((a) => a.id === responsableId);
      if (!ag) throw new ErrorApp(400, 'responsable_invalido', 'El responsable tiene que ser alguien activo del equipo que atienda oportunidades.');
      sucursal = ag.sucursalId;
      // Quien solo ve lo suyo no puede pasar la oportunidad a otra sucursal fuera de su alcance.
      const a = await alcance(cx, u, 'oportunidades.asignar');
      if (a.tipo === 'sucursal' && ag.sucursalId !== a.sucursalId) throw prohibido();
      if (a.tipo === 'propios' && responsableId !== u.id) throw prohibido();
    }
    await repo.asignar(cx, id, responsableId, sucursal);
    await repo.registrarCambio(cx, { oportunidadId: id, tipo: 'responsable', responsableAnterior: o.responsableId, responsableNuevo: responsableId, usuarioId: u.id });
    if (responsableId && responsableId !== u.id) {
      await repo.notificar(cx, [responsableId], { tipo: 'crm.asignada', titulo: 'Te asignaron una oportunidad', cuerpo: `${u.nombre} te la asignó.`, enlace: `/personas/${o.personaId}#op-${id}` });
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'oportunidades.asignada', entidad: 'oportunidades', entidadId: id, antes: { responsableId: o.responsableId }, despues: { responsableId }, ip });
  });
}

export async function editar(
  u: Usuario,
  id: number,
  d: { titulo: string | null; operacion: OperacionOportunidad; montoEstimado: string | null; moneda: Moneda | null; proximaAccion: string | null; proximaAccionEn: string | null },
  ip: string | null,
): Promise<void> {
  await enTransaccion(async (cx) => {
    const o = await conAcceso(cx, u, id, 'oportunidades.editar', true);
    if (!OPERACIONES_DE[o.embudo].includes(d.operacion)) throw new ErrorApp(400, 'operacion_invalida', 'Esa operación no corresponde a este embudo.');
    const antes = await repo.tarjeta(cx, id);
    await repo.editar(cx, id, { ...d, proximaAccionEn: d.proximaAccionEn ? new Date(d.proximaAccionEn) : null });
    if (antes && (antes.monto !== d.montoEstimado || antes.moneda !== d.moneda) && d.montoEstimado) {
      await repo.registrarCambio(cx, { oportunidadId: id, tipo: 'monto', monto: d.montoEstimado, moneda: d.moneda, usuarioId: u.id });
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'oportunidades.editada', entidad: 'oportunidades', entidadId: id, despues: d, ip });
  });
}

export async function guardarBusqueda(
  u: Usuario,
  id: number,
  d: repo.DatosBusqueda,
  ip: string | null,
): Promise<void> {
  await enTransaccion(async (cx) => {
    const o = await conAcceso(cx, u, id, 'oportunidades.editar', true);
    if (o.embudo !== 'demanda') throw new ErrorApp(400, 'solo_demanda', 'Qué busca se carga en las oportunidades de demanda.');
    if (!(await repo.tiposValidos(cx, d.tipos))) throw new ErrorApp(400, 'tipo_invalido', 'Elegí tipos de propiedad de la lista.');
    if (!(await repo.ubicacionesValidas(cx, d.ubicaciones))) throw new ErrorApp(400, 'ubicacion_invalida', 'Elegí ubicaciones de la lista.');
    if (!(await repo.amenitiesValidos(cx, d.amenities))) throw new ErrorApp(400, 'amenity_invalido', 'Elegí lo imprescindible de la lista.');
    const busquedaId = await repo.guardarBusqueda(cx, { personaId: o.personaId, oportunidadId: id, ...d });
    // Se cruza en el momento con la cartera publicada: la ficha muestra las coincidencias al volver.
    await calcularBusqueda(cx, busquedaId);
    await repo.tocar(cx, id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'oportunidades.busqueda', entidad: 'oportunidades', entidadId: id, despues: d, ip });
  });
}

export interface NuevaOportunidad {
  personaId: number | null;
  persona: { nombre: string; apellido: string | null; email: string | null; telefono: string | null };
  embudo: ClaveEmbudo;
  operacion: OperacionOportunidad;
  canal: Canal;
  propiedadCodigo: string | null;
  mensaje: string | null;
  titulo: string | null;
  responsableId: number | null;
}

/** Carga manual desde el panel ("+ Oportunidad"): pasa por el mismo camino que una consulta. */
export async function crear(u: Usuario, d: NuevaOportunidad, ip: string | null): Promise<{ personaId: number; oportunidadId: number; oportunidadNueva: boolean }> {
  exigir(u, 'oportunidades.editar');
  if (!OPERACIONES_DE[d.embudo].includes(d.operacion)) throw new ErrorApp(400, 'operacion_invalida', 'Esa operación no corresponde a este embudo.');
  const db = pool();
  if (d.personaId) {
    const { verPersona } = await import('./personas');
    await verPersona(db, u, d.personaId);
  }
  let propiedadId: number | null = null;
  if (d.propiedadCodigo) {
    const p = await repo.propiedadParaConsulta(db, { codigo: d.propiedadCodigo.trim().toUpperCase() });
    if (!p) throw new ErrorApp(400, 'propiedad_inexistente', `No hay ninguna propiedad con el código ${d.propiedadCodigo}.`);
    propiedadId = p.id;
  }
  // Responsable: quien solo atiende lo suyo se la queda; quien puede asignar elige o deja la asignación automática.
  const a = alcanceDe(u, 'oportunidades.asignar');
  let responsableId = d.responsableId;
  if (!a || a === 'propios') responsableId = u.id;
  if (responsableId !== null && !(await repo.agentes(db)).some((x) => x.id === responsableId)) {
    throw new ErrorApp(400, 'responsable_invalido', 'El responsable tiene que ser alguien activo del equipo que atienda oportunidades.');
  }
  const tipo: TipoConsulta = d.embudo === 'captacion' ? 'alta_propietario' : propiedadId ? 'consulta' : 'busqueda_activa';
  const r = await enTransaccion((cx) =>
    procesarConsulta(cx, {
      persona: d.persona,
      personaId: d.personaId,
      canal: d.canal,
      tipo,
      operacion: d.operacion,
      propiedadId,
      mensaje: d.mensaje,
      titulo: d.titulo,
      registradoPor: u.id,
      responsableId,
      ip,
    }),
  );
  return { personaId: r.personaId, oportunidadId: r.oportunidadId, oportunidadNueva: r.oportunidadNueva };
}

/** Registra una interacción del equipo (llamada, WhatsApp, nota…). Si es un contacto con la persona, cumple el SLA. */
export async function cuentaContacto(cx: Parameters<typeof marcarContacto>[0], oportunidadId: number | null, tipo: Parameters<typeof cuentaComoContacto>[0], direccion: Parameters<typeof cuentaComoContacto>[1]) {
  if (oportunidadId && cuentaComoContacto(tipo, direccion)) await marcarContacto(cx, oportunidadId);
}


/** Panel: lo que falta responder, el embudo de los últimos 30 días y el tiempo de primera respuesta. */
export async function resumenPanel(u: Usuario): Promise<ResumenPanel | null> {
  if (!tienePermiso(u, 'oportunidades.ver')) return null;
  const db = pool();
  const a = await alcance(db, u, 'oportunidades.ver');
  const [embudos, sin, promedio, sla] = await Promise.all([repo.embudos(db), repo.sinContactar(db, a), repo.promedioPrimeraRespuesta(db, 30, a), minutosSla(db)]);
  const ahora = new Date();
  return {
    sinContactar: sin.map((x) => aTarjeta(x, undefined, sla, ahora)),
    embudos: await Promise.all(embudos.map(async (e) => ({ clave: e.clave, nombre: e.nombre, etapas: await repo.resumenEmbudo(db, e.id, 30, a) }))),
    promedioPrimeraRespuesta: promedio,
    slaMinutos: sla,
    verTodos: a.tipo !== 'propios',
  };
}

export type { ResumenPanel, Tablero };
