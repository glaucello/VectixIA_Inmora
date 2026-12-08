import 'server-only';
import { nombreCompleto } from '@/dominio/crm';
import { NOMBRE_CONSERVACION, NOMBRE_ESTADO, type Moneda } from '@/dominio/propiedades';
import type { Candidato, Comparable, DetalleTasacion, EstadoTasacion, InformeTasacion, OperacionTasacion, TasacionAgenda, TasacionResumen } from '@/dominio/tasaciones';
import { ESTADOS_TASACION_ABIERTOS, FUENTE_CARTERA } from '@/dominio/tasaciones';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// Tasaciones con ACM (migraciones 005 y 016) e informes en documentos_generados.

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown) => (v ? new Date(v as string | Date).toISOString() : null);
const ABIERTOS_SQL = ESTADOS_TASACION_ABIERTOS.map((e) => `'${e}'`).join(', ');

export type AlcanceTasaciones = { tipo: 'todos' } | { tipo: 'sucursal'; sucursalId: number } | { tipo: 'propios'; usuarioId: number };

function condicion(a: AlcanceTasaciones): { sql: string; params: unknown[] } {
  if (a.tipo === 'todos') return { sql: '1 = 1', params: [] };
  if (a.tipo === 'sucursal') return { sql: 'p.sucursal_id = ?', params: [a.sucursalId] };
  return { sql: '(t.tasador_id = ? OR t.creado_por = ?)', params: [a.usuarioId, a.usuarioId] };
}

export interface TasacionBase {
  id: number;
  propiedadId: number;
  oportunidadId: number | null;
  tasadorId: number | null;
  creadoPor: number | null;
  sucursalId: number;
  estado: EstadoTasacion;
  operacion: OperacionTasacion;
  fechaVisita: Date | null;
  finVisita: Date | null;
  moneda: Moneda;
}

const SELECT = `
  SELECT t.*, p.codigo, p.sucursal_id, p.calle, p.altura, p.piso, p.depto, ub.nombre AS zona,
         ut.nombre AS tasador_nombre, pe.id AS persona_id, pe.nombre AS persona_nombre, pe.apellido AS persona_apellido
    FROM tasaciones t
    JOIN propiedades p ON p.id = t.propiedad_id
    JOIN ubicaciones ub ON ub.id = p.ubicacion_id
    LEFT JOIN usuarios ut ON ut.id = t.tasador_id
    LEFT JOIN oportunidades o ON o.id = t.oportunidad_id
    LEFT JOIN personas pe ON pe.id = o.persona_id`;

function aBase(r: Record<string, unknown>): TasacionBase {
  return {
    id: Number(r.id),
    propiedadId: Number(r.propiedad_id),
    oportunidadId: n(r.oportunidad_id),
    tasadorId: n(r.tasador_id),
    creadoPor: n(r.creado_por),
    sucursalId: Number(r.sucursal_id),
    estado: r.estado as EstadoTasacion,
    operacion: r.operacion as OperacionTasacion,
    fechaVisita: r.fecha_visita ? new Date(r.fecha_visita as string) : null,
    finVisita: r.fin_visita ? new Date(r.fin_visita as string) : null,
    moneda: r.moneda as Moneda,
  };
}

export function direccionDe(r: { calle?: unknown; altura?: unknown; piso?: unknown; depto?: unknown }): string {
  const calle = [r.calle, r.altura].filter(Boolean).join(' ');
  const piso = [r.piso ? `piso ${String(r.piso)}` : null, r.depto ? `depto ${String(r.depto)}` : null].filter(Boolean).join(' ');
  return [calle || 'Sin dirección', piso].filter(Boolean).join(', ');
}

function aResumen(r: Record<string, unknown>): TasacionResumen {
  return {
    id: Number(r.id),
    estado: r.estado as EstadoTasacion,
    operacion: r.operacion as OperacionTasacion,
    fechaVisita: iso(r.fecha_visita),
    finVisita: iso(r.fin_visita),
    tasador: r.tasador_id ? { id: Number(r.tasador_id), nombre: String(r.tasador_nombre) } : null,
    propiedad: { id: Number(r.propiedad_id), codigo: String(r.codigo) },
    direccion: direccionDe(r),
    zona: String(r.zona),
    propietario: r.persona_id ? { id: Number(r.persona_id), nombre: nombreCompleto({ nombre: String(r.persona_nombre), apellido: (r.persona_apellido as string) ?? null }) } : null,
    oportunidadId: n(r.oportunidad_id),
    moneda: r.moneda as Moneda,
    valorSugerido: n(r.valor_sugerido),
  };
}

export type FilaTasacion = TasacionBase & {
  resumen: TasacionResumen;
  valorMinimo: number | null;
  valorSugerido: number | null;
  valorMaximo: number | null;
  valorPretendido: number | null;
  supReferencia: number | null;
  tipoCambio: number | null;
  conclusiones: string | null;
};

export async function porId(ex: Ejecutor, id: number, bloquear = false): Promise<FilaTasacion | null> {
  const r = await fila<Record<string, unknown>>(ex, `${SELECT} WHERE t.id = ?${bloquear ? ' FOR UPDATE OF t' : ''}`, [id]);
  if (!r) return null;
  return {
    ...aBase(r),
    resumen: aResumen(r),
    valorMinimo: n(r.valor_minimo),
    valorSugerido: n(r.valor_sugerido),
    valorMaximo: n(r.valor_maximo),
    valorPretendido: n(r.valor_pretendido),
    supReferencia: n(r.sup_referencia_m2),
    tipoCambio: n(r.tipo_cambio),
    conclusiones: (r.conclusiones as string) ?? null,
  };
}

export async function listar(ex: Ejecutor, a: AlcanceTasaciones, f: { estado: 'abiertas' | 'informadas' | 'canceladas' | 'todas' }): Promise<TasacionResumen[]> {
  const c = condicion(a);
  const estado =
    f.estado === 'abiertas' ? `t.estado IN (${ABIERTOS_SQL})` : f.estado === 'informadas' ? "t.estado = 'informada'" : f.estado === 'canceladas' ? "t.estado = 'cancelada'" : '1 = 1';
  const r = await filas<Record<string, unknown>>(ex, `${SELECT} WHERE ${c.sql} AND ${estado} ORDER BY COALESCE(t.fecha_visita, t.creado_en) DESC LIMIT 200`, c.params);
  return r.map(aResumen);
}

/** Las de una oportunidad (la más reciente primero). */
export async function deOportunidades(ex: Ejecutor, ids: number[]): Promise<Map<number, TasacionResumen>> {
  if (!ids.length) return new Map();
  const r = await filas<Record<string, unknown>>(ex, `${SELECT} WHERE t.oportunidad_id IN (${ids.map(() => '?').join(',')}) ORDER BY t.creado_en DESC, t.id DESC`, ids);
  const m = new Map<number, TasacionResumen>();
  for (const x of r) if (!m.has(Number(x.oportunidad_id))) m.set(Number(x.oportunidad_id), aResumen(x));
  return m;
}

export async function abiertaDe(ex: Ejecutor, oportunidadId: number): Promise<number | null> {
  const r = await fila<{ id: number }>(ex, `SELECT id FROM tasaciones WHERE oportunidad_id = ? AND estado IN (${ABIERTOS_SQL}) LIMIT 1`, [oportunidadId]);
  return r ? Number(r.id) : null;
}

/** La oportunidad tiene alguna tasación con valores (para pasar a "Tasada"). */
export async function conValores(ex: Ejecutor, oportunidadId: number): Promise<boolean> {
  return !!(await fila(ex, "SELECT 1 AS x FROM tasaciones WHERE oportunidad_id = ? AND estado IN ('realizada','informada') LIMIT 1", [oportunidadId]));
}

export async function crear(
  ex: Ejecutor,
  d: { propiedadId: number; oportunidadId: number | null; tasadorId: number; inicio: Date; fin: Date; operacion: OperacionTasacion; moneda: Moneda; valorPretendido: number | null; supReferencia: number | null; creadoPor: number },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO tasaciones (propiedad_id, oportunidad_id, tasador_id, estado, fecha_visita, fin_visita, operacion, sup_referencia_m2, moneda, valor_pretendido, creado_por)
     VALUES (?, ?, ?, 'agendada', ?, ?, ?, ?, ?, ?, ?)`,
    [d.propiedadId, d.oportunidadId, d.tasadorId, d.inicio, d.fin, d.operacion, d.supReferencia, d.moneda, d.valorPretendido, d.creadoPor],
  );
  return r.insertId;
}

export async function reprogramar(ex: Ejecutor, id: number, d: { tasadorId: number; inicio: Date; fin: Date }): Promise<void> {
  await ejecutar(ex, 'UPDATE tasaciones SET tasador_id = ?, fecha_visita = ?, fin_visita = ? WHERE id = ?', [d.tasadorId, d.inicio, d.fin, id]);
}

export async function guardarValores(
  ex: Ejecutor,
  id: number,
  d: { moneda: Moneda; supReferencia: number | null; tipoCambio: number | null; valorPretendido: number | null; valorMinimo: number | null; valorSugerido: number | null; valorMaximo: number | null; conclusiones: string | null },
): Promise<void> {
  const conValores = d.valorMinimo !== null && d.valorSugerido !== null && d.valorMaximo !== null;
  await ejecutar(
    ex,
    `UPDATE tasaciones SET moneda = ?, sup_referencia_m2 = ?, tipo_cambio = ?, valor_pretendido = ?, valor_minimo = ?, valor_sugerido = ?, valor_maximo = ?, conclusiones = ?,
            estado = CASE WHEN estado = 'informada' THEN 'informada' WHEN ? THEN 'realizada' ELSE 'agendada' END,
            realizada_en = CASE WHEN ? THEN COALESCE(realizada_en, CURRENT_TIMESTAMP(3)) ELSE realizada_en END
      WHERE id = ?`,
    [d.moneda, d.supReferencia, d.tipoCambio, d.valorPretendido, d.valorMinimo, d.valorSugerido, d.valorMaximo, d.conclusiones, conValores, conValores, id],
  );
}

export async function informar(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, "UPDATE tasaciones SET estado = 'informada', informado_en = CURRENT_TIMESTAMP(3) WHERE id = ?", [id]);
}

export async function cancelar(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, "UPDATE tasaciones SET estado = 'cancelada', cancelada_en = CURRENT_TIMESTAMP(3) WHERE id = ?", [id]);
}

/** Lo que la tasación necesita de la propiedad (superficies y características). */
export async function datosPropiedad(ex: Ejecutor, id: number): Promise<DetalleTasacion['propiedadDatos'] | null> {
  const r = await fila<Record<string, unknown>>(
    ex,
    `SELECT tp.nombre AS tipo, p.ambientes, p.dormitorios, p.banos, p.cocheras, p.sup_cubierta_m2, p.sup_semicubierta_m2, p.sup_total_m2,
            p.antiguedad_anios, p.a_estrenar, p.estado_conservacion, p.estado
       FROM propiedades p JOIN tipos_propiedad tp ON tp.id = p.tipo_propiedad_id WHERE p.id = ?`,
    [id],
  );
  if (!r) return null;
  return {
    tipo: String(r.tipo),
    ambientes: n(r.ambientes),
    dormitorios: n(r.dormitorios),
    banos: n(r.banos),
    cocheras: n(r.cocheras),
    supCubierta: n(r.sup_cubierta_m2),
    supSemicubierta: n(r.sup_semicubierta_m2),
    supTotal: n(r.sup_total_m2),
    antiguedad: Number(r.a_estrenar) === 1 ? 0 : n(r.antiguedad_anios),
    conservacion: r.estado_conservacion ? (NOMBRE_CONSERVACION[r.estado_conservacion as keyof typeof NOMBRE_CONSERVACION] ?? String(r.estado_conservacion)) : null,
    estado: NOMBRE_ESTADO[r.estado as keyof typeof NOMBRE_ESTADO] ?? String(r.estado),
  };
}

// ── Agenda del tasador ───────────────────────────────────────────────────────

/** Otra tasación abierta del mismo tasador que se pisa con la franja. */
export async function superpuesta(ex: Ejecutor, tasadorId: number, inicio: Date, fin: Date, salvo: number | null): Promise<{ id: number; inicio: Date; fin: Date; codigo: string } | null> {
  const r = await fila<Record<string, unknown>>(
    ex,
    `SELECT t.id, t.fecha_visita, t.fin_visita, p.codigo FROM tasaciones t JOIN propiedades p ON p.id = t.propiedad_id
      WHERE t.tasador_id = ? AND t.estado = 'agendada' AND t.fecha_visita < ? AND t.fin_visita > ?${salvo ? ' AND t.id <> ?' : ''}
      ORDER BY t.fecha_visita LIMIT 1`,
    [tasadorId, fin, inicio, ...(salvo ? [salvo] : [])],
  );
  return r ? { id: Number(r.id), inicio: new Date(r.fecha_visita as string), fin: new Date(r.fin_visita as string), codigo: String(r.codigo) } : null;
}

export async function entre(ex: Ejecutor, desde: Date, hasta: Date, a: AlcanceTasaciones | { tipo: 'usuarios'; ids: number[] }, tasadorId: number | null): Promise<TasacionAgenda[]> {
  const where = ["t.estado IN ('agendada','realizada','informada')", 't.fecha_visita < ?', 't.fin_visita > ?'];
  const params: unknown[] = [hasta, desde];
  if (a.tipo === 'usuarios') {
    if (!a.ids.length) return [];
    where.push(`t.tasador_id IN (${a.ids.map(() => '?').join(',')})`);
    params.push(...a.ids);
  } else {
    const c = condicion(a);
    where.push(c.sql);
    params.push(...c.params);
  }
  if (tasadorId) {
    where.push('t.tasador_id = ?');
    params.push(tasadorId);
  }
  const r = await filas<Record<string, unknown>>(ex, `${SELECT} WHERE ${where.join(' AND ')} AND t.tasador_id IS NOT NULL ORDER BY t.fecha_visita`, params);
  return r.map((x) => ({
    id: Number(x.id),
    inicio: iso(x.fecha_visita)!,
    fin: iso(x.fin_visita)!,
    estado: x.estado as EstadoTasacion,
    codigo: String(x.codigo),
    zona: String(x.zona),
    direccion: direccionDe(x),
    propietario: x.persona_id ? nombreCompleto({ nombre: String(x.persona_nombre), apellido: (x.persona_apellido as string) ?? null }) : null,
    tasador: { id: Number(x.tasador_id), nombre: String(x.tasador_nombre) },
  }));
}

// ── Comparables ──────────────────────────────────────────────────────────────

export async function comparables(ex: Ejecutor, tasacionId: number): Promise<Comparable[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT c.*, p.codigo FROM tasacion_comparables c LEFT JOIN propiedades p ON p.id = c.propiedad_id WHERE c.tasacion_id = ? ORDER BY c.orden, c.id`,
    [tasacionId],
  );
  return r.map((x) => ({
    id: Number(x.id),
    propiedadId: n(x.propiedad_id),
    codigo: (x.codigo as string) ?? null,
    descripcion: String(x.descripcion ?? ''),
    fuente: (x.fuente as string) ?? null,
    direccion: (x.direccion as string) ?? null,
    supCubierta: n(x.sup_cubierta_m2),
    precio: Number(x.precio),
    moneda: x.moneda as Moneda,
    esCierre: Number(x.es_cierre) === 1,
    ajustePct: n(x.ajuste_pct),
  }));
}

export async function cantidadComparables(ex: Ejecutor, tasacionId: number): Promise<number> {
  const r = await fila<{ c: number }>(ex, 'SELECT COUNT(*) AS c FROM tasacion_comparables WHERE tasacion_id = ?', [tasacionId]);
  return Number(r?.c ?? 0);
}

export async function agregarComparable(
  ex: Ejecutor,
  tasacionId: number,
  d: { propiedadId: number | null; descripcion: string; fuente: string | null; direccion: string | null; supCubierta: number | null; precio: number; moneda: Moneda; esCierre: boolean; ajustePct: number | null },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO tasacion_comparables (tasacion_id, orden, propiedad_id, descripcion, fuente, direccion, sup_cubierta_m2, precio, moneda, es_cierre, ajuste_pct)
     SELECT ?, COALESCE(MAX(orden), 0) + 1, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM tasacion_comparables WHERE tasacion_id = ?`,
    [tasacionId, d.propiedadId, d.descripcion, d.fuente, d.direccion, d.supCubierta, d.precio, d.moneda, d.esCierre ? 1 : 0, d.ajustePct, tasacionId],
  );
  return r.insertId;
}

export async function ajustarComparable(ex: Ejecutor, tasacionId: number, id: number, ajustePct: number | null): Promise<boolean> {
  const r = await ejecutar(ex, 'UPDATE tasacion_comparables SET ajuste_pct = ? WHERE id = ? AND tasacion_id = ?', [ajustePct, id, tasacionId]);
  return r.affectedRows > 0;
}

export async function quitarComparable(ex: Ejecutor, tasacionId: number, id: number): Promise<boolean> {
  const r = await ejecutar(ex, 'DELETE FROM tasacion_comparables WHERE id = ? AND tasacion_id = ?', [id, tasacionId]);
  return r.affectedRows > 0;
}

/**
 * Propiedades de la cartera parecidas: mismo tipo y operación con precio y superficie cubierta, en la
 * misma zona o en las vecinas (mismo partido o comuna). Las vendidas o alquiladas cuentan como cierre.
 */
export async function candidatos(ex: Ejecutor, t: { id: number; propiedadId: number; operacion: OperacionTasacion }): Promise<Candidato[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.codigo, COALESCE(p.titulo, CONCAT(tp.nombre, ' en ', u.nombre)) AS titulo, u.nombre AS zona, p.sup_cubierta_m2, p.estado,
            o.precio, o.moneda, (p.ubicacion_id = s.ubicacion_id) AS misma_zona,
            EXISTS (SELECT 1 FROM tasacion_comparables c WHERE c.tasacion_id = ? AND c.propiedad_id = p.id) AS ya
       FROM propiedades s
       JOIN ubicaciones su ON su.id = s.ubicacion_id
       JOIN propiedades p ON p.tipo_propiedad_id = s.tipo_propiedad_id AND p.id <> s.id AND p.eliminado_en IS NULL
       JOIN ubicaciones u ON u.id = p.ubicacion_id
       JOIN tipos_propiedad tp ON tp.id = p.tipo_propiedad_id
       JOIN propiedad_operaciones o ON o.propiedad_id = p.id AND o.operacion = ? AND o.precio IS NOT NULL
      WHERE s.id = ?
        AND p.estado NOT IN ('borrador','baja')
        AND p.sup_cubierta_m2 > 0
        AND (p.ubicacion_id = s.ubicacion_id OR u.padre_id = su.padre_id OR u.padre_id = s.ubicacion_id OR p.ubicacion_id = su.padre_id)
      ORDER BY misma_zona DESC, ABS(p.sup_cubierta_m2 - COALESCE(s.sup_cubierta_m2, p.sup_cubierta_m2)), p.id DESC
      LIMIT 20`,
    [t.id, t.operacion, t.propiedadId],
  );
  return r.map((x) => ({
    propiedadId: Number(x.id),
    codigo: String(x.codigo),
    titulo: String(x.titulo),
    zona: String(x.zona),
    supCubierta: Number(x.sup_cubierta_m2),
    precio: Number(x.precio),
    moneda: x.moneda as Moneda,
    esCierre: x.estado === 'vendida' || x.estado === 'alquilada',
    yaAgregado: Number(x.ya) === 1,
  }));
}

/** Una propiedad de la cartera como comparable (los datos se copian: el comparable no cambia si la propiedad cambia). */
export async function comoComparable(ex: Ejecutor, propiedadId: number, operacion: OperacionTasacion): Promise<Omit<Candidato, 'yaAgregado'> | null> {
  const x = await fila<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.codigo, COALESCE(p.titulo, CONCAT(tp.nombre, ' en ', u.nombre)) AS titulo, u.nombre AS zona, p.sup_cubierta_m2, p.estado, o.precio, o.moneda
       FROM propiedades p JOIN ubicaciones u ON u.id = p.ubicacion_id JOIN tipos_propiedad tp ON tp.id = p.tipo_propiedad_id
       JOIN propiedad_operaciones o ON o.propiedad_id = p.id AND o.operacion = ? AND o.precio IS NOT NULL
      WHERE p.id = ? AND p.eliminado_en IS NULL AND p.estado NOT IN ('borrador','baja')`,
    [operacion, propiedadId],
  );
  return x
    ? {
        propiedadId: Number(x.id),
        codigo: String(x.codigo),
        titulo: String(x.titulo),
        zona: String(x.zona),
        supCubierta: Number(x.sup_cubierta_m2 ?? 0),
        precio: Number(x.precio),
        moneda: x.moneda as Moneda,
        esCierre: x.estado === 'vendida' || x.estado === 'alquilada',
      }
    : null;
}

export { FUENTE_CARTERA };

// ── Informes ─────────────────────────────────────────────────────────────────

export async function informes(ex: Ejecutor, tasacionId: number): Promise<(InformeTasacion & { archivo: string })[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT d.id, d.version, d.creado_en, d.archivo, d.tamano_bytes, u.nombre AS por FROM documentos_generados d LEFT JOIN usuarios u ON u.id = d.generado_por
      WHERE d.entidad = 'tasaciones' AND d.entidad_id = ? AND d.tipo = 'tasacion' ORDER BY d.version DESC`,
    [tasacionId],
  );
  return r.map((x) => ({ id: Number(x.id), version: Number(x.version), creadoEn: iso(x.creado_en)!, generadoPor: (x.por as string) ?? null, tamano: Number(x.tamano_bytes), archivo: String(x.archivo) }));
}

export async function proximaVersion(ex: Ejecutor, tasacionId: number): Promise<number> {
  const r = await fila<{ v: number | null }>(ex, "SELECT MAX(version) AS v FROM documentos_generados WHERE entidad = 'tasaciones' AND entidad_id = ? AND tipo = 'tasacion' FOR UPDATE", [tasacionId]);
  return Number(r?.v ?? 0) + 1;
}

export async function guardarInforme(
  ex: Ejecutor,
  d: { tasacionId: number; version: number; marcaVersionId: number | null; archivo: string; tamano: number; sha256: string; usuarioId: number },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO documentos_generados (tipo, entidad, entidad_id, version, marca_version_id, archivo, tamano_bytes, sha256, publico, generado_por)
     VALUES ('tasacion', 'tasaciones', ?, ?, ?, ?, ?, ?, 0, ?)`,
    [d.tasacionId, d.version, d.marcaVersionId, d.archivo, d.tamano, d.sha256, d.usuarioId],
  );
  return r.insertId;
}

/** Tasadores posibles: activos con el permiso de tasaciones. */
export async function tasadores(ex: Ejecutor): Promise<{ id: number; nombre: string; sucursalId: number }[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT DISTINCT u.id, u.nombre, u.sucursal_id FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND u.es_soporte = 0 AND rp.permiso_clave = 'tasaciones.gestionar' ORDER BY u.nombre`,
  );
  return r.map((x) => ({ id: Number(x.id), nombre: String(x.nombre), sucursalId: Number(x.sucursal_id) }));
}

/** Liga la propiedad creada a la oportunidad de captación. */
export async function ligarPropiedad(ex: Ejecutor, oportunidadId: number, propiedadId: number): Promise<void> {
  await ejecutar(ex, 'UPDATE oportunidades SET propiedad_id = ? WHERE id = ? AND propiedad_id IS NULL', [propiedadId, oportunidadId]);
}
