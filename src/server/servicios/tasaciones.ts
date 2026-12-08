import 'server-only';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection } from 'mysql2/promise';
import { esFecha, fechaAr, horaAr, instanteAr } from '@/dominio/agenda';
import { alcanceDe, tienePermiso } from '@/dominio/permisos';
import type { Moneda } from '@/dominio/propiedades';
import {
  calcularAcm,
  FUENTE_CARTERA,
  MAX_COMPARABLES,
  NOMBRE_OPERACION_TASACION,
  plata,
  supReferencia,
  type Candidato,
  type DetalleTasacion,
  type OperacionTasacion,
  type TasacionResumen,
} from '@/dominio/tasaciones';
import { rutaSegura } from '../archivos';
import { enTransaccion, pool } from '../db';
import { informeTasacion } from '../pdf/tasacion';
import * as agendaRepo from '../repos/agenda';
import * as auditoria from '../repos/auditoria';
import * as cotizaciones from '../repos/cotizaciones';
import * as crmRepo from '../repos/crm';
import * as marcaRepo from '../repos/marca';
import * as parametros from '../repos/parametros';
import * as propiedades from '../repos/propiedades';
import * as repo from '../repos/tasaciones';
import type { Ejecutor } from '../repos/tipos';
import { DatosPropiedad } from '../esquemas/propiedades';
import { exigir } from './acceso';
import { marcarContacto } from './crm';
import { ErrorApp, prohibido } from './errores';
import { conAcceso as oportunidadConAcceso } from './oportunidades';
import { crearEn as crearPropiedad } from './propiedades';
import type { Usuario } from './sesion';
import { temaDelSitio } from './tema';

// Tasación con ACM (M4, captación). Quien atiende la oportunidad de captación agenda la tasación: si
// la oportunidad todavía no tiene propiedad, se crea en borrador a nombre del captador con la
// dirección (decisión del 08/12/2026). El tasador carga comparables de la cartera y externos, fija
// los valores y genera el informe PDF con la marca; la oportunidad pasa a "Tasada".

export const PARAM_DURACION = 'tasaciones.duracion_min';
const SUBCARPETA = 'documentos';

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa tasación.');
const fechaHora = (d: Date) => `${fechaAr(d).split('-').reverse().join('/')} ${horaAr(d)}`;

async function alcance(ex: Ejecutor, u: Usuario): Promise<repo.AlcanceTasaciones> {
  const a = alcanceDe(u, 'tasaciones.gestionar');
  if (!a) throw prohibido();
  if (a === 'todos') return { tipo: 'todos' };
  if (a === 'sucursal') return { tipo: 'sucursal', sucursalId: await propiedades.sucursalDe(ex, u.id) };
  return { tipo: 'propios', usuarioId: u.id };
}

const cubre = (a: repo.AlcanceTasaciones, t: Pick<repo.TasacionBase, 'tasadorId' | 'creadoPor' | 'sucursalId'>) =>
  a.tipo === 'todos' || (a.tipo === 'sucursal' ? t.sucursalId === a.sucursalId : t.tasadorId === a.usuarioId || t.creadoPor === a.usuarioId);

async function conAcceso(ex: Ejecutor, u: Usuario, id: number, bloquear = false): Promise<repo.FilaTasacion> {
  exigir(u, 'tasaciones.gestionar');
  const t = await repo.porId(ex, id, bloquear);
  if (!t || !cubre(await alcance(ex, u), t)) throw noExiste();
  return t;
}

function editable(t: repo.TasacionBase): void {
  if (t.estado === 'cancelada') throw new ErrorApp(409, 'tasacion_cancelada', 'La tasación está cancelada.');
}

function franja(d: { fecha: string; hora: string; duracionMin: number }): { inicio: Date; fin: Date } {
  if (!esFecha(d.fecha)) throw new ErrorApp(400, 'fecha_invalida', 'La fecha no es válida.');
  const inicio = instanteAr(d.fecha, d.hora);
  return { inicio, fin: new Date(inicio.getTime() + d.duracionMin * 60_000) };
}

/** El tasador no puede tener otra tasación ni una visita en la misma franja. */
async function sinConflicto(cx: PoolConnection, tasadorId: number, inicio: Date, fin: Date, salvo: number | null): Promise<void> {
  await agendaRepo.bloquearAgente(cx, tasadorId);
  const t = await repo.superpuesta(cx, tasadorId, inicio, fin, salvo);
  if (t) throw new ErrorApp(409, 'conflicto_horario', `Se pisa con la tasación de ${t.codigo} (${horaAr(t.inicio)} a ${horaAr(t.fin)}). Elegí otro horario.`);
  const v = await agendaRepo.superpuesta(cx, tasadorId, inicio, fin, null);
  if (v) throw new ErrorApp(409, 'conflicto_horario', `Se pisa con la visita de ${v.persona} a ${v.codigo} (${horaAr(v.inicio)} a ${horaAr(v.fin)}). Elegí otro horario.`);
}

async function elegirTasador(ex: Ejecutor, u: Usuario, tasadorId: number | null): Promise<number> {
  const id = tasadorId ?? (tienePermiso(u, 'tasaciones.gestionar') ? u.id : null);
  if (id === null) throw new ErrorApp(400, 'tasador_requerido', 'Elegí quién hace la tasación.');
  if (!(await repo.tasadores(ex)).some((t) => t.id === id)) throw new ErrorApp(400, 'tasador_invalido', 'La tasación tiene que quedar a cargo de alguien activo que haga tasaciones.');
  return id;
}

/** Avanza la oportunidad de captación hasta la etapa indicada (nunca la hace retroceder). */
async function avanzarCaptacion(cx: PoolConnection, oportunidadId: number | null, clave: 'tasacion_agendada' | 'tasada', usuarioId: number): Promise<void> {
  if (!oportunidadId) return;
  const o = await crmRepo.base(cx, oportunidadId, true);
  if (!o || o.embudo !== 'captacion' || o.resultado !== 'abierta') return;
  const embudo = (await crmRepo.embudos(cx)).find((e) => e.id === o.embudoId);
  const actual = embudo?.etapas.find((e) => e.id === o.etapaId);
  const destino = embudo?.etapas.find((e) => e.clave === clave);
  if (!actual || !destino || actual.orden >= destino.orden) return;
  await crmRepo.cambiarEtapa(cx, o.id, { etapaId: destino.id, cerrada: false, motivoId: null, detalle: null });
  await crmRepo.registrarCambio(cx, { oportunidadId: o.id, tipo: 'etapa', etapaAnterior: o.etapaId, etapaNueva: destino.id, usuarioId });
}

async function nota(cx: PoolConnection, t: { oportunidadId: number | null; propiedadId: number }, resumen: string, usuarioId: number): Promise<void> {
  if (!t.oportunidadId) return;
  const o = await crmRepo.base(cx, t.oportunidadId);
  if (o) await crmRepo.crearInteraccion(cx, { personaId: o.personaId, oportunidadId: o.id, propiedadId: t.propiedadId, tipo: 'sistema', direccion: 'interna', resumen, usuarioId });
}

// ── Agendar desde la oportunidad de captación ────────────────────────────────

export interface DatosAgendarTasacion {
  operacion: OperacionTasacion;
  fecha: string;
  hora: string;
  duracionMin: number;
  tasadorId: number | null;
  moneda: Moneda;
  valorPretendido: number | null;
  /** Solo si la oportunidad todavía no tiene propiedad. */
  propiedad: { tipoId: number; ubicacionId: number; calle: string; altura: string | null; piso: string | null; depto: string | null; supCubierta: number | null; ambientes: number | null } | null;
}

export async function agendar(u: Usuario, oportunidadId: number, d: DatosAgendarTasacion, ip: string | null): Promise<{ id: number; propiedad: { id: number; codigo: string; nueva: boolean } }> {
  const { inicio, fin } = franja(d);
  if (inicio.getTime() < Date.now() - 5 * 60_000) throw new ErrorApp(400, 'en_el_pasado', 'La tasación tiene que ser a futuro.');
  return enTransaccion(async (cx) => {
    const o = await oportunidadConAcceso(cx, u, oportunidadId, 'oportunidades.editar', true);
    if (o.embudo !== 'captacion') throw new ErrorApp(400, 'no_es_captacion', 'La tasación se agenda desde una oportunidad de captación.');
    if (o.resultado !== 'abierta') throw new ErrorApp(409, 'oportunidad_cerrada', 'La oportunidad está cerrada.');
    if (await repo.abiertaDe(cx, oportunidadId)) throw new ErrorApp(409, 'tasacion_abierta', 'Esta oportunidad ya tiene una tasación en curso.');
    const tasadorId = await elegirTasador(cx, u, d.tasadorId);
    await sinConflicto(cx, tasadorId, inicio, fin, null);

    let propiedad: { id: number; codigo: string; nueva: boolean };
    if (o.propiedadId) {
      const p = await propiedades.porId(cx, o.propiedadId);
      if (!p) throw new ErrorApp(409, 'propiedad_inexistente', 'La propiedad de la oportunidad ya no existe.');
      propiedad = { id: p.id, codigo: p.codigo, nueva: false };
    } else {
      if (!d.propiedad) throw new ErrorApp(400, 'falta_propiedad', 'Completá el tipo y la dirección de la propiedad.');
      exigir(u, 'propiedades.crear');
      const datos = DatosPropiedad.parse({
        tipoId: d.propiedad.tipoId,
        ubicacionId: d.propiedad.ubicacionId,
        calle: d.propiedad.calle,
        altura: d.propiedad.altura,
        piso: d.propiedad.piso,
        depto: d.propiedad.depto,
        supCubierta: d.propiedad.supCubierta,
        ambientes: d.propiedad.ambientes,
        // A nombre de quien atiende la captación (o de quien agenda, si nadie la tiene).
        captadorId: o.responsableId ?? u.id,
        operaciones: [{ operacion: d.operacion, precio: null, moneda: d.moneda, periodo: d.operacion === 'venta' ? 'total' : 'mensual', publicada: false }],
      });
      const creada = await crearPropiedad(cx, u, datos, ip, 'backoffice');
      await repo.ligarPropiedad(cx, oportunidadId, creada.id);
      propiedad = { ...creada, nueva: true };
    }

    const sup = supReferencia((await repo.datosPropiedad(cx, propiedad.id))!);
    const id = await repo.crear(cx, { propiedadId: propiedad.id, oportunidadId, tasadorId, inicio, fin, operacion: d.operacion, moneda: d.moneda, valorPretendido: d.valorPretendido, supReferencia: sup, creadoPor: u.id });
    await avanzarCaptacion(cx, oportunidadId, 'tasacion_agendada', u.id);
    await marcarContacto(cx, oportunidadId);
    await crmRepo.tocar(cx, oportunidadId);
    const tasador = (await repo.tasadores(cx)).find((t) => t.id === tasadorId)!;
    await nota(cx, { oportunidadId, propiedadId: propiedad.id }, `Tasación agendada para el ${fechaHora(inicio)} con ${tasador.nombre} en ${propiedad.codigo}${propiedad.nueva ? ' (propiedad creada en borrador)' : ''}.`, u.id);
    if (tasadorId !== u.id) {
      await crmRepo.notificar(cx, [tasadorId], { tipo: 'tasaciones.asignada', titulo: `Te agendaron una tasación en ${propiedad.codigo}`, cuerpo: `${fechaHora(inicio)}. La agendó ${u.nombre}.`, enlace: `/tasaciones/${id}` });
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tasaciones.agendada', entidad: 'tasaciones', entidadId: id, despues: { ...d, propiedadId: propiedad.id, propiedadNueva: propiedad.nueva }, ip });
    return { id, propiedad };
  });
}

// ── Pantallas ────────────────────────────────────────────────────────────────

export async function listado(u: Usuario, estado: 'abiertas' | 'informadas' | 'canceladas' | 'todas'): Promise<TasacionResumen[]> {
  exigir(u, 'tasaciones.gestionar');
  const db = pool();
  return repo.listar(db, await alcance(db, u), { estado });
}

async function mepHoy(ex: Ejecutor): Promise<number | null> {
  return (await cotizaciones.vigente(ex, fechaAr(new Date())))?.tasa ?? null;
}

async function armarDetalle(ex: Ejecutor, t: repo.FilaTasacion): Promise<DetalleTasacion> {
  const [p, comparables, informes, mep] = await Promise.all([repo.datosPropiedad(ex, t.propiedadId), repo.comparables(ex, t.id), repo.informes(ex, t.id), mepHoy(ex)]);
  return {
    ...t.resumen,
    valorSugerido: t.valorSugerido,
    valorMinimo: t.valorMinimo,
    valorMaximo: t.valorMaximo,
    valorPretendido: t.valorPretendido,
    supReferencia: t.supReferencia,
    tipoCambio: t.tipoCambio,
    conclusiones: t.conclusiones,
    propiedadDatos: p!,
    comparables,
    informes: informes.map(({ archivo: _a, ...i }) => i),
    mepHoy: mep,
    puede: { editar: t.estado !== 'cancelada' },
  };
}

export async function detalle(u: Usuario, id: number): Promise<DetalleTasacion> {
  const db = pool();
  return armarDetalle(db, await conAcceso(db, u, id));
}

export async function candidatos(u: Usuario, id: number): Promise<Candidato[]> {
  const db = pool();
  const t = await conAcceso(db, u, id);
  return repo.candidatos(db, { id: t.id, propiedadId: t.propiedadId, operacion: t.operacion });
}

/** Tasadores para elegir al agendar. */
export async function tasadores(): Promise<{ id: number; nombre: string }[]> {
  return (await repo.tasadores(pool())).map(({ id, nombre }) => ({ id, nombre }));
}

export async function duracionPorDefecto(ex: Ejecutor = pool()): Promise<number> {
  return parametros.leer(ex, PARAM_DURACION, 60);
}

// ── Comparables ──────────────────────────────────────────────────────────────

export type NuevoComparable =
  | { origen: 'cartera'; propiedadId: number; ajustePct: number | null }
  | { origen: 'externo'; descripcion: string; fuente: string | null; direccion: string | null; supCubierta: number; precio: number; moneda: Moneda; esCierre: boolean; ajustePct: number | null };

export async function agregarComparable(u: Usuario, id: number, d: NuevoComparable, ip: string | null): Promise<{ id: number }> {
  return enTransaccion(async (cx) => {
    const t = await conAcceso(cx, u, id, true);
    editable(t);
    if ((await repo.cantidadComparables(cx, id)) >= MAX_COMPARABLES) throw new ErrorApp(409, 'demasiados', `Hasta ${MAX_COMPARABLES} comparables por tasación.`);
    let cid: number;
    if (d.origen === 'cartera') {
      if (d.propiedadId === t.propiedadId) throw new ErrorApp(400, 'misma_propiedad', 'La propiedad no puede ser comparable de sí misma.');
      if ((await repo.comparables(cx, id)).some((c) => c.propiedadId === d.propiedadId)) throw new ErrorApp(409, 'repetido', 'Esa propiedad ya está entre los comparables.');
      const p = await repo.comoComparable(cx, d.propiedadId, t.operacion);
      if (!p) throw new ErrorApp(400, 'sin_precio', `Esa propiedad no tiene precio de ${t.operacion === 'venta' ? 'venta' : 'alquiler'}.`);
      cid = await repo.agregarComparable(cx, id, {
        propiedadId: p.propiedadId,
        descripcion: `${p.codigo} · ${p.titulo}`.slice(0, 300),
        fuente: FUENTE_CARTERA,
        // De la cartera solo la zona: el informe lo ve el propietario.
        direccion: p.zona,
        supCubierta: p.supCubierta || null,
        precio: p.precio,
        moneda: p.moneda,
        esCierre: p.esCierre,
        ajustePct: d.ajustePct,
      });
    } else {
      cid = await repo.agregarComparable(cx, id, { propiedadId: null, descripcion: d.descripcion, fuente: d.fuente, direccion: d.direccion, supCubierta: d.supCubierta, precio: d.precio, moneda: d.moneda, esCierre: d.esCierre, ajustePct: d.ajustePct });
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tasaciones.comparable', entidad: 'tasaciones', entidadId: id, despues: d, ip });
    return { id: cid };
  });
}

export async function ajustarComparable(u: Usuario, id: number, comparableId: number, ajustePct: number | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const t = await conAcceso(cx, u, id, true);
    editable(t);
    if (!(await repo.ajustarComparable(cx, id, comparableId, ajustePct))) throw new ErrorApp(404, 'no_encontrado', 'Ese comparable no está en la tasación.');
  });
}

export async function quitarComparable(u: Usuario, id: number, comparableId: number, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const t = await conAcceso(cx, u, id, true);
    editable(t);
    if (!(await repo.quitarComparable(cx, id, comparableId))) throw new ErrorApp(404, 'no_encontrado', 'Ese comparable no está en la tasación.');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tasaciones.comparable_quitado', entidad: 'tasaciones', entidadId: id, despues: { comparableId }, ip });
  });
}

// ── Valores, informe y ciclo ─────────────────────────────────────────────────

export interface DatosValores {
  moneda: Moneda;
  supReferencia: number | null;
  tipoCambio: number | null;
  valorPretendido: number | null;
  valorMinimo: number | null;
  valorSugerido: number | null;
  valorMaximo: number | null;
  conclusiones: string | null;
}

export async function guardarValores(u: Usuario, id: number, d: DatosValores, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const t = await conAcceso(cx, u, id, true);
    editable(t);
    const otraMoneda = (await repo.comparables(cx, id)).some((c) => c.moneda !== d.moneda);
    const tipoCambio = otraMoneda ? (d.tipoCambio ?? t.tipoCambio ?? (await mepHoy(cx))) : null;
    if (otraMoneda && !tipoCambio) throw new ErrorApp(400, 'falta_dolar', 'Hay comparables en otra moneda: cargá el dólar para convertirlos (o el dólar MEP en Maestros y dólar).');
    await repo.guardarValores(cx, id, { ...d, tipoCambio });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tasaciones.valores', entidad: 'tasaciones', entidadId: id, antes: { min: t.valorMinimo, max: t.valorMaximo }, despues: d, ip });
  });
}

/** Genera una versión nueva del informe PDF (las anteriores se conservan) y pasa la oportunidad a "Tasada". */
export async function informar(u: Usuario, id: number, ip: string | null): Promise<{ version: number }> {
  const tema = await temaDelSitio();
  const logo = await logoParaPdf(tema);
  return enTransaccion(async (cx) => {
    const t = await conAcceso(cx, u, id, true);
    editable(t);
    if (t.valorMinimo === null || t.valorSugerido === null || t.valorMaximo === null) throw new ErrorApp(409, 'faltan_valores', 'Guardá los valores mínimo, sugerido y máximo antes de generar el informe.');
    const det = await armarDetalle(cx, t);
    const acm = calcularAcm(det.comparables, { moneda: det.moneda, tipoCambio: det.tipoCambio, supReferencia: det.supReferencia, operacion: det.operacion });
    const pdf = await informeTasacion({ tema, logo, t: det, acm, generadoPor: u.nombre, ahora: new Date() });
    const version = await repo.proximaVersion(cx, id);
    const relativa = path.posix.join(SUBCARPETA, 'tasaciones', `tasacion-${id}-v${version}.pdf`);
    const destino = rutaSegura(SUBCARPETA, relativa);
    await mkdir(path.dirname(destino), { recursive: true });
    await writeFile(destino, pdf);
    const marca = await marcaRepo.marcaAplicada(cx);
    await repo.guardarInforme(cx, { tasacionId: id, version, marcaVersionId: marca?.version_id ?? null, archivo: relativa, tamano: pdf.length, sha256: createHash('sha256').update(pdf).digest('hex'), usuarioId: u.id });
    await repo.informar(cx, id);
    await avanzarCaptacion(cx, t.oportunidadId, 'tasada', u.id);
    if (t.oportunidadId) await crmRepo.tocar(cx, t.oportunidadId);
    await nota(cx, t, `Tasación informada: ${plata(t.valorSugerido, t.moneda)} sugerido (${plata(t.valorMinimo, t.moneda)} a ${plata(t.valorMaximo, t.moneda)}), ${NOMBRE_OPERACION_TASACION[t.operacion].toLowerCase()}. Informe v${version}.`, u.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tasaciones.informe', entidad: 'tasaciones', entidadId: id, despues: { version }, ip });
    return { version };
  });
}

async function logoParaPdf(tema: Awaited<ReturnType<typeof temaDelSitio>>): Promise<Buffer | null> {
  if (tema.logos.principal && /\.(png|jpe?g)$/i.test(tema.logos.principal)) {
    const propio = await readFile(rutaSegura('marca', tema.logos.principal)).catch(() => null);
    if (propio) return propio;
  }
  return readFile(path.join(/* turbopackIgnore: true */ process.cwd(), 'public', 'marca', 'logo-horizontal-transparente.png')).catch(() => null);
}

export async function descargarInforme(u: Usuario, id: number, version: number | null): Promise<{ contenido: Buffer; nombre: string }> {
  const db = pool();
  const t = await conAcceso(db, u, id);
  const lista = await repo.informes(db, id);
  const inf = version ? lista.find((i) => i.version === version) : lista[0];
  if (!inf) throw new ErrorApp(404, 'sin_informe', 'Todavía no hay un informe generado.');
  const contenido = await readFile(rutaSegura(SUBCARPETA, inf.archivo)).catch(() => null);
  if (!contenido) throw new ErrorApp(404, 'sin_archivo', 'No se encontró el archivo del informe.');
  return { contenido, nombre: `tasacion-${t.resumen.propiedad.codigo}-v${inf.version}.pdf` };
}

export async function reprogramar(u: Usuario, id: number, d: { fecha: string; hora: string; duracionMin: number; tasadorId: number | null }, ip: string | null): Promise<void> {
  const { inicio, fin } = franja(d);
  if (inicio.getTime() < Date.now() - 5 * 60_000) throw new ErrorApp(400, 'en_el_pasado', 'La tasación tiene que ser a futuro.');
  await enTransaccion(async (cx) => {
    const t = await conAcceso(cx, u, id, true);
    if (t.estado !== 'agendada' && t.estado !== 'solicitada') throw new ErrorApp(409, 'no_reprogramable', 'Solo se reprograma una tasación que todavía no tiene valores.');
    const tasadorId = await elegirTasador(cx, u, d.tasadorId ?? t.tasadorId);
    await sinConflicto(cx, tasadorId, inicio, fin, id);
    await repo.reprogramar(cx, id, { tasadorId, inicio, fin });
    await nota(cx, t, `Tasación reprogramada para el ${fechaHora(inicio)}.`, u.id);
    if (tasadorId !== u.id) await crmRepo.notificar(cx, [tasadorId], { tipo: 'tasaciones.reprogramada', titulo: `Tasación de ${t.resumen.propiedad.codigo} reprogramada`, cuerpo: fechaHora(inicio), enlace: `/tasaciones/${id}` });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tasaciones.reprogramada', entidad: 'tasaciones', entidadId: id, antes: { inicio: t.fechaVisita, tasadorId: t.tasadorId }, despues: d, ip });
  });
}

export async function cancelar(u: Usuario, id: number, motivo: string | null, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const t = await conAcceso(cx, u, id, true);
    if (t.estado === 'cancelada' || t.estado === 'informada') throw new ErrorApp(409, 'no_cancelable', t.estado === 'informada' ? 'La tasación ya está informada.' : 'La tasación ya está cancelada.');
    await repo.cancelar(cx, id);
    await nota(cx, t, `Tasación cancelada${motivo ? `: ${motivo}` : '.'}`, u.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tasaciones.cancelada', entidad: 'tasaciones', entidadId: id, despues: { motivo }, ip });
  });
}

