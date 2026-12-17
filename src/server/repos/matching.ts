import 'server-only';
import type { BusquedaMatch, CoincidenciaPropiedad, Criterio, Interesado, PropiedadMatch, Zona } from '@/dominio/matching';
import { ESTADOS_PORTAL } from '@/dominio/portal-busqueda';
import { precioTexto, type Moneda, type Operacion, type Periodo } from '@/dominio/propiedades';
import { condicionAlcance, type AlcanceOportunidades } from './crm';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

export type { CoincidenciaPropiedad, Interesado };

// Coincidencias entre búsquedas activas (embudo de Demanda) y propiedades publicadas.

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const marcas = (a: unknown[]) => a.map(() => '?').join(',');
const LAT = (c: string) => `IF(${c} IS NULL, NULL, ST_Latitude(${c}))`;
const LON = (c: string) => `IF(${c} IS NULL, NULL, ST_Longitude(${c}))`;
const json = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;

const ESTADOS = ESTADOS_PORTAL.map((e) => `'${e}'`).join(', ');
/** Publicada: en un estado visible y con alguna operación publicada. */
const PUBLICADA = `p.eliminado_en IS NULL AND p.estado IN (${ESTADOS}) AND EXISTS (SELECT 1 FROM propiedad_operaciones po WHERE po.propiedad_id = p.id AND po.publicada = 1)`;
/** Búsqueda que cuenta: activa y de una oportunidad abierta. */
const BUSQUEDA_VIGENTE = 'b.activa = 1 AND o.cerrada_en IS NULL AND o.eliminado_en IS NULL';

/** Las ubicaciones pedidas y todas sus superiores, para armar la cadena de cada una. */
async function cadenas(ex: Ejecutor, ids: number[]): Promise<Map<number, Zona[]>> {
  const m = new Map<number, Zona[]>();
  if (!ids.length) return m;
  const r = await filas<{ id: number; padre_id: number | null; nombre: string; lat: number | null; lon: number | null }>(
    ex,
    `WITH RECURSIVE a AS (SELECT id, padre_id, nombre, centro FROM ubicaciones WHERE id IN (${marcas(ids)})
       UNION SELECT u.id, u.padre_id, u.nombre, u.centro FROM ubicaciones u JOIN a ON u.id = a.padre_id)
     SELECT id, padre_id, nombre, ${LAT('centro')} AS lat, ${LON('centro')} AS lon FROM a`,
    ids,
  );
  const por = new Map(r.map((x) => [Number(x.id), { id: Number(x.id), padreId: n(x.padre_id), nombre: x.nombre, lat: n(x.lat), lon: n(x.lon) }]));
  for (const id of ids) {
    const cadena: Zona[] = [];
    for (let u = por.get(id); u && cadena.length < 10; u = u.padreId === null ? undefined : por.get(u.padreId)) cadena.push(u);
    m.set(id, cadena);
  }
  return m;
}

/** Propiedades publicadas con lo que hace falta para evaluarlas (todas, o las de la lista). */
export async function propiedades(ex: Ejecutor, ids?: number[]): Promise<Map<number, PropiedadMatch>> {
  const m = new Map<number, PropiedadMatch>();
  if (ids && !ids.length) return m;
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.tipo_propiedad_id, t.nombre AS tipo, p.ubicacion_id, p.ambientes, p.dormitorios, p.banos, p.cocheras,
            p.sup_total_m2, p.sup_cubierta_m2, p.expensas_ordinarias, p.moneda_expensas
       FROM propiedades p JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id
      WHERE ${PUBLICADA}${ids ? ` AND p.id IN (${marcas(ids)})` : ''}`,
    ids ?? [],
  );
  if (!r.length) return m;
  const pids = r.map((x) => Number(x.id));
  const [ops, ams, ubic] = await Promise.all([
    filas<{ propiedad_id: number; operacion: Operacion; precio: string | null; moneda: Moneda; periodo_precio: Periodo }>(
      ex,
      `SELECT propiedad_id, operacion, precio, moneda, periodo_precio FROM propiedad_operaciones WHERE publicada = 1 AND propiedad_id IN (${marcas(pids)})`,
      pids,
    ),
    filas<{ propiedad_id: number; clave: string }>(ex, `SELECT pa.propiedad_id, a.clave FROM propiedad_amenities pa JOIN amenities a ON a.id = pa.amenity_id WHERE pa.propiedad_id IN (${marcas(pids)})`, pids),
    cadenas(ex, [...new Set(r.map((x) => Number(x.ubicacion_id)))]),
  ]);
  for (const x of r) {
    const id = Number(x.id);
    m.set(id, {
      tipoId: Number(x.tipo_propiedad_id),
      tipo: String(x.tipo),
      ubicaciones: ubic.get(Number(x.ubicacion_id)) ?? [],
      operaciones: ops
        .filter((o) => Number(o.propiedad_id) === id)
        .map((o) => ({ operacion: o.operacion, precio: o.precio === null ? null : Number(o.precio), moneda: o.moneda, periodo: o.periodo_precio })),
      ambientes: n(x.ambientes),
      dormitorios: n(x.dormitorios),
      banos: n(x.banos),
      cocheras: n(x.cocheras),
      supTotal: n(x.sup_total_m2),
      supCubierta: n(x.sup_cubierta_m2),
      expensas: n(x.expensas_ordinarias),
      monedaExpensas: (x.moneda_expensas as Moneda | null) ?? null,
      amenities: ams.filter((a) => Number(a.propiedad_id) === id).map((a) => a.clave),
    });
  }
  return m;
}

export interface BusquedaVigente extends BusquedaMatch {
  id: number;
  oportunidadId: number;
}

/** Búsquedas activas de oportunidades abiertas (todas, o las de la lista). */
export async function busquedas(ex: Ejecutor, ids?: number[]): Promise<Map<number, BusquedaVigente>> {
  const m = new Map<number, BusquedaVigente>();
  if (ids && !ids.length) return m;
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT b.id, b.oportunidad_id, b.operacion, b.moneda, b.precio_minimo, b.precio_maximo, b.ambientes_min, b.dormitorios_min,
            b.banos_min, b.cocheras_min, b.sup_min_m2, b.expensas_maximas, b.amenities
       FROM busquedas_activas b JOIN oportunidades o ON o.id = b.oportunidad_id
      WHERE ${BUSQUEDA_VIGENTE}${ids ? ` AND b.id IN (${marcas(ids)})` : ''}`,
    ids ?? [],
  );
  if (!r.length) return m;
  const bids = r.map((x) => Number(x.id));
  const [tipos, zonas, nombres] = await Promise.all([
    filas<{ busqueda_id: number; tipo_propiedad_id: number }>(ex, `SELECT busqueda_id, tipo_propiedad_id FROM busqueda_activa_tipos WHERE busqueda_id IN (${marcas(bids)})`, bids),
    filas<{ busqueda_id: number; id: number; padre_id: number | null; nombre: string; lat: number | null; lon: number | null }>(
      ex,
      `SELECT bu.busqueda_id, u.id, u.padre_id, u.nombre, ${LAT('u.centro')} AS lat, ${LON('u.centro')} AS lon FROM busqueda_activa_ubicaciones bu JOIN ubicaciones u ON u.id = bu.ubicacion_id WHERE bu.busqueda_id IN (${marcas(bids)})`,
      bids,
    ),
    filas<{ clave: string; nombre: string }>(ex, 'SELECT clave, nombre FROM amenities'),
  ]);
  const nombre = new Map(nombres.map((a) => [a.clave, a.nombre]));
  for (const x of r) {
    const id = Number(x.id);
    const claves = json<string[] | null>(x.amenities) ?? [];
    m.set(id, {
      id,
      oportunidadId: Number(x.oportunidad_id),
      operacion: x.operacion as Operacion,
      moneda: x.moneda as Moneda,
      precioMinimo: n(x.precio_minimo),
      precioMaximo: n(x.precio_maximo),
      tipos: tipos.filter((t) => Number(t.busqueda_id) === id).map((t) => Number(t.tipo_propiedad_id)),
      zonas: zonas.filter((z) => Number(z.busqueda_id) === id).map((z) => ({ id: Number(z.id), padreId: n(z.padre_id), nombre: z.nombre, lat: n(z.lat), lon: n(z.lon) })),
      ambientesMin: n(x.ambientes_min),
      dormitoriosMin: n(x.dormitorios_min),
      banosMin: n(x.banos_min),
      cocherasMin: n(x.cocheras_min),
      supMin: n(x.sup_min_m2),
      expensasMax: n(x.expensas_maximas),
      amenities: claves.filter((c) => nombre.has(c)).map((c) => ({ clave: c, nombre: nombre.get(c)! })),
    });
  }
  return m;
}

/**
 * Guarda (o actualiza) la coincidencia. Una nueva queda sin avisar, salvo que se pida marcarla
 * avisada (cuando la calcula quien está mirando la búsqueda). Devuelve si era nueva.
 */
export async function guardar(
  ex: Ejecutor,
  d: { propiedadId: number; busquedaId: number; disparador: 'publicacion' | 'baja_precio' | 'nueva_busqueda' | 'recalculo'; puntaje: number; detalle: Criterio[]; avisada: boolean },
): Promise<boolean> {
  const r = await ejecutar(
    ex,
    `INSERT INTO coincidencias (propiedad_id, busqueda_activa_id, disparador, puntaje, detalle, estado, notificado_agente_en)
     VALUES (?, ?, ?, ?, ?, ?, ${d.avisada ? 'CURRENT_TIMESTAMP(3)' : 'NULL'})
     ON DUPLICATE KEY UPDATE puntaje = VALUES(puntaje), detalle = VALUES(detalle)`,
    [d.propiedadId, d.busquedaId, d.disparador, d.puntaje, JSON.stringify(d.detalle), d.avisada ? 'notificada' : 'nueva'],
  );
  return r.affectedRows === 1;
}

/**
 * Borra las que dejaron de coincidir. Las enviadas o descartadas quedan (son historia de la
 * oportunidad); las demás se van.
 */
export async function quitarDePropiedad(ex: Ejecutor, propiedadId: number, siguen: number[]): Promise<void> {
  await ejecutar(
    ex,
    `DELETE FROM coincidencias WHERE propiedad_id = ? AND busqueda_activa_id IS NOT NULL AND estado IN ('nueva', 'notificada')${siguen.length ? ` AND busqueda_activa_id NOT IN (${marcas(siguen)})` : ''}`,
    [propiedadId, ...siguen],
  );
}

export async function quitarDeBusqueda(ex: Ejecutor, busquedaId: number, siguen: number[]): Promise<void> {
  await ejecutar(
    ex,
    `DELETE FROM coincidencias WHERE busqueda_activa_id = ? AND estado IN ('nueva', 'notificada')${siguen.length ? ` AND propiedad_id NOT IN (${marcas(siguen)})` : ''}`,
    [busquedaId, ...siguen],
  );
}

export async function marcarCalculada(ex: Ejecutor, busquedaId: number): Promise<void> {
  await ejecutar(ex, 'UPDATE busquedas_activas SET matching_en = CURRENT_TIMESTAMP(3) WHERE id = ?', [busquedaId]);
}

/** Búsquedas vigentes que nunca se calcularon (las de antes del matching), de a pocas. */
export async function sinCalcular(ex: Ejecutor, limite: number): Promise<number[]> {
  const r = await filas<{ id: number }>(
    ex,
    `SELECT b.id FROM busquedas_activas b JOIN oportunidades o ON o.id = b.oportunidad_id WHERE ${BUSQUEDA_VIGENTE} AND b.matching_en IS NULL ORDER BY b.id LIMIT ${Math.max(1, Math.min(200, limite))}`,
  );
  return r.map((x) => Number(x.id));
}

export interface ParaAvisar {
  id: number;
  responsableId: number;
  oportunidadId: number;
  personaId: number;
  persona: string;
  puntaje: number;
  codigo: string;
}

/**
 * Coincidencias de la propiedad que hay que avisar al responsable de la oportunidad: las que nunca se
 * avisaron y, si bajó el precio, también las avisadas antes (menos las descartadas).
 */
export async function paraAvisar(ex: Ejecutor, propiedadId: number, bajoDesde: Date | null): Promise<ParaAvisar[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT c.id, o.responsable_id, o.id AS oportunidad_id, o.persona_id, TRIM(CONCAT(pe.nombre, ' ', IFNULL(pe.apellido, ''))) AS persona, c.puntaje, p.codigo
       FROM coincidencias c
       JOIN busquedas_activas b ON b.id = c.busqueda_activa_id
       JOIN oportunidades o ON o.id = b.oportunidad_id
       JOIN personas pe ON pe.id = o.persona_id
       JOIN propiedades p ON p.id = c.propiedad_id
      WHERE c.propiedad_id = ? AND ${BUSQUEDA_VIGENTE} AND o.responsable_id IS NOT NULL AND c.estado <> 'descartada'
        AND (c.notificado_agente_en IS NULL${bajoDesde ? ' OR c.notificado_agente_en < ?' : ''})
      ORDER BY c.puntaje DESC, c.id
      FOR UPDATE OF c`,
    bajoDesde ? [propiedadId, bajoDesde] : [propiedadId],
  );
  return r.map((x) => ({
    id: Number(x.id),
    responsableId: Number(x.responsable_id),
    oportunidadId: Number(x.oportunidad_id),
    personaId: Number(x.persona_id),
    persona: String(x.persona),
    puntaje: Number(x.puntaje),
    codigo: String(x.codigo),
  }));
}

export async function marcarAvisadas(ex: Ejecutor, ids: number[]): Promise<void> {
  if (!ids.length) return;
  await ejecutar(ex, `UPDATE coincidencias SET notificado_agente_en = CURRENT_TIMESTAMP(3), estado = IF(estado = 'nueva', 'notificada', estado) WHERE id IN (${marcas(ids)})`, ids);
}

/** Coincidencias de las oportunidades (solo propiedades que siguen publicadas), de mayor a menor puntaje. */
export async function deOportunidades(ex: Ejecutor, oportunidadIds: number[]): Promise<Map<number, CoincidenciaPropiedad[]>> {
  const m = new Map<number, CoincidenciaPropiedad[]>();
  if (!oportunidadIds.length) return m;
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT b.oportunidad_id, c.propiedad_id, p.codigo, COALESCE(p.titulo, CONCAT(t.nombre, ' en ', u.nombre)) AS titulo, u.nombre AS ubicacion,
            c.puntaje, c.detalle, c.estado, po.precio, po.moneda, po.periodo_precio, po.precio_visible,
            EXISTS (SELECT 1 FROM propiedades_enviadas e WHERE e.oportunidad_id = b.oportunidad_id AND e.propiedad_id = c.propiedad_id) AS ya
       FROM coincidencias c
       JOIN busquedas_activas b ON b.id = c.busqueda_activa_id
       JOIN propiedades p ON p.id = c.propiedad_id
       JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id
       JOIN ubicaciones u ON u.id = p.ubicacion_id
       LEFT JOIN propiedad_operaciones po ON po.propiedad_id = p.id AND po.operacion = b.operacion
      WHERE b.oportunidad_id IN (${marcas(oportunidadIds)}) AND b.activa = 1 AND ${PUBLICADA}
      ORDER BY c.puntaje DESC, p.destacada DESC, c.id`,
    oportunidadIds,
  );
  for (const x of r) {
    const op = Number(x.oportunidad_id);
    const lista = m.get(op) ?? [];
    lista.push({
      propiedadId: Number(x.propiedad_id),
      codigo: String(x.codigo),
      titulo: String(x.titulo),
      ubicacion: String(x.ubicacion),
      precio:
        x.moneda === null || x.moneda === undefined
          ? 'Consultar'
          : precioTexto({ precio: n(x.precio), moneda: x.moneda as Moneda, periodo: x.periodo_precio as Periodo, precioVisible: Number(x.precio_visible) === 1 }),
      puntaje: Number(x.puntaje),
      detalle: json<Criterio[]>(x.detalle),
      estado: x.estado as CoincidenciaPropiedad['estado'],
      yaEnviada: Number(x.ya) === 1,
    });
    m.set(op, lista);
  }
  return m;
}

/** Interesados con oportunidad abierta cuya búsqueda coincide con la propiedad, dentro del alcance. */
export async function interesados(ex: Ejecutor, propiedadId: number, alcance: AlcanceOportunidades): Promise<Interesado[]> {
  const a = condicionAlcance(alcance);
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT o.id AS oportunidad_id, o.persona_id, TRIM(CONCAT(pe.nombre, ' ', IFNULL(pe.apellido, ''))) AS persona, us.nombre AS responsable,
            c.puntaje, c.detalle, c.estado
       FROM coincidencias c
       JOIN busquedas_activas b ON b.id = c.busqueda_activa_id
       JOIN oportunidades o ON o.id = b.oportunidad_id
       JOIN personas pe ON pe.id = o.persona_id
       LEFT JOIN usuarios us ON us.id = o.responsable_id
      WHERE c.propiedad_id = ? AND ${BUSQUEDA_VIGENTE} AND ${a.sql}
      ORDER BY c.estado = 'descartada', c.puntaje DESC, o.id
      LIMIT 100`,
    [propiedadId, ...a.params],
  );
  return r.map((x) => ({
    oportunidadId: Number(x.oportunidad_id),
    personaId: Number(x.persona_id),
    persona: String(x.persona),
    responsable: x.responsable === null ? null : String(x.responsable),
    puntaje: Number(x.puntaje),
    detalle: json<Criterio[]>(x.detalle),
    estado: x.estado as Interesado['estado'],
  }));
}

/** Descartar o volver a mostrar una coincidencia de la oportunidad. Devuelve si existía. */
export async function cambiarEstado(ex: Ejecutor, oportunidadId: number, propiedadId: number, estado: 'descartada' | 'notificada'): Promise<boolean> {
  const r = await ejecutar(
    ex,
    `UPDATE coincidencias c JOIN busquedas_activas b ON b.id = c.busqueda_activa_id SET c.estado = ?
      WHERE b.oportunidad_id = ? AND c.propiedad_id = ? AND b.activa = 1`,
    [estado, oportunidadId, propiedadId],
  );
  return r.affectedRows > 0;
}

/** Al mandarle propiedades al interesado, las coincidencias de esas propiedades quedan como enviadas. */
export async function marcarEnviadas(ex: Ejecutor, oportunidadId: number, propiedadIds: number[]): Promise<void> {
  if (!propiedadIds.length) return;
  await ejecutar(
    ex,
    `UPDATE coincidencias c JOIN busquedas_activas b ON b.id = c.busqueda_activa_id SET c.estado = 'enviada'
      WHERE b.oportunidad_id = ? AND c.propiedad_id IN (${marcas(propiedadIds)})`,
    [oportunidadId, ...propiedadIds],
  );
}

/** Si la búsqueda de la oportunidad ya se calculó alguna vez (y cuál es). */
export async function busquedaDe(ex: Ejecutor, oportunidadId: number): Promise<{ id: number; calculada: boolean } | null> {
  const r = await fila<{ id: number; matching_en: Date | null }>(ex, 'SELECT id, matching_en FROM busquedas_activas WHERE oportunidad_id = ? AND activa = 1 ORDER BY id LIMIT 1', [oportunidadId]);
  return r && { id: Number(r.id), calculada: r.matching_en !== null };
}
