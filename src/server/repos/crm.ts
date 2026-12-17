import 'server-only';
import type {
  BusquedaActiva,
  Canal,
  CambioOportunidad,
  ClaveEmbudo,
  ConsultaFicha,
  Direccion,
  Embudo,
  Etapa,
  Interaccion,
  OperacionOportunidad,
  Prioridad,
  ReglaAsignacion,
  ResultadoEtapa,
  Tarea,
  TipoConsulta,
  TipoInteraccion,
} from '@/dominio/crm';
import type { Moneda, Operacion } from '@/dominio/propiedades';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// CRM: embudos, oportunidades, consultas, interacciones, tareas y asignación (migración 008).

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : null);
const s = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Qué oportunidades ve o toca alguien: las suyas (responsable o creadas por él), las de su sucursal o todas. */
export type AlcanceOportunidades = { tipo: 'todos' } | { tipo: 'sucursal'; sucursalId: number } | { tipo: 'propios'; usuarioId: number };

export function condicionAlcance(a: AlcanceOportunidades): { sql: string; params: unknown[] } {
  if (a.tipo === 'sucursal') return { sql: 'o.sucursal_id = ?', params: [a.sucursalId] };
  if (a.tipo === 'propios') return { sql: '(o.responsable_id = ? OR o.creado_por = ?)', params: [a.usuarioId, a.usuarioId] };
  return { sql: '1 = 1', params: [] };
}

// ── Embudos ──────────────────────────────────────────────────────────────────

export async function embudos(ex: Ejecutor): Promise<Embudo[]> {
  const es = await filas<{ id: number; clave: ClaveEmbudo; nombre: string }>(ex, 'SELECT id, clave, nombre FROM embudos WHERE activo = 1 ORDER BY orden, id');
  const et = await filas<Record<string, unknown>>(ex, 'SELECT id, embudo_id, clave, nombre, orden, resultado, probabilidad FROM etapas_embudo WHERE activa = 1 ORDER BY embudo_id, orden, id');
  return es.map((e) => ({
    id: Number(e.id),
    clave: e.clave,
    nombre: e.nombre,
    etapas: et.filter((x) => Number(x.embudo_id) === Number(e.id)).map(aEtapa),
  }));
}

const aEtapa = (x: Record<string, unknown>): Etapa => ({
  id: Number(x.id),
  clave: String(x.clave),
  nombre: String(x.nombre),
  orden: Number(x.orden),
  resultado: x.resultado as ResultadoEtapa,
  probabilidad: n(x.probabilidad),
});

export async function etapa(ex: Ejecutor, id: number): Promise<(Etapa & { embudoId: number }) | null> {
  const r = await fila<Record<string, unknown>>(ex, 'SELECT id, embudo_id, clave, nombre, orden, resultado, probabilidad FROM etapas_embudo WHERE id = ? AND activa = 1', [id]);
  return r && { ...aEtapa(r), embudoId: Number(r.embudo_id) };
}

export async function embudoPorClave(ex: Ejecutor, clave: ClaveEmbudo): Promise<{ id: number; primeraEtapaId: number } | null> {
  const r = await fila<{ id: number; etapa: number }>(
    ex,
    `SELECT e.id, (SELECT et.id FROM etapas_embudo et WHERE et.embudo_id = e.id AND et.activa = 1 AND et.resultado = 'abierta' ORDER BY et.orden, et.id LIMIT 1) AS etapa
       FROM embudos e WHERE e.clave = ? AND e.activo = 1`,
    [clave],
  );
  return r && r.etapa ? { id: Number(r.id), primeraEtapaId: Number(r.etapa) } : null;
}

// ── Oportunidades ────────────────────────────────────────────────────────────

export interface OportunidadBase {
  id: number;
  personaId: number;
  embudoId: number;
  embudo: ClaveEmbudo;
  etapaId: number;
  resultado: ResultadoEtapa;
  operacion: OperacionOportunidad;
  propiedadId: number | null;
  responsableId: number | null;
  sucursalId: number | null;
  creadoPor: number | null;
  primerContactoEn: Date | null;
  cerradaEn: Date | null;
  creadoEn: Date;
}

const SELECT_BASE = `SELECT o.id, o.persona_id, o.embudo_id, em.clave AS embudo, o.etapa_id, et.resultado, o.operacion, o.propiedad_id, o.responsable_id,
  o.sucursal_id, o.creado_por, o.primer_contacto_en, o.cerrada_en, o.creado_en
  FROM oportunidades o JOIN embudos em ON em.id = o.embudo_id JOIN etapas_embudo et ON et.id = o.etapa_id`;

const aBase = (r: Record<string, unknown>): OportunidadBase => ({
  id: Number(r.id),
  personaId: Number(r.persona_id),
  embudoId: Number(r.embudo_id),
  embudo: r.embudo as ClaveEmbudo,
  etapaId: Number(r.etapa_id),
  resultado: r.resultado as ResultadoEtapa,
  operacion: r.operacion as OperacionOportunidad,
  propiedadId: n(r.propiedad_id),
  responsableId: n(r.responsable_id),
  sucursalId: n(r.sucursal_id),
  creadoPor: n(r.creado_por),
  primerContactoEn: (r.primer_contacto_en as Date) ?? null,
  cerradaEn: (r.cerrada_en as Date) ?? null,
  creadoEn: r.creado_en as Date,
});

export async function base(ex: Ejecutor, id: number, paraActualizar = false): Promise<OportunidadBase | null> {
  const r = await fila<Record<string, unknown>>(ex, `${SELECT_BASE} WHERE o.id = ? AND o.eliminado_en IS NULL${paraActualizar ? ' FOR UPDATE' : ''}`, [id]);
  return r && aBase(r);
}

/** La oportunidad abierta de esa persona en ese embudo (la más reciente), para sumarle la consulta nueva. */
export async function abiertaDe(ex: Ejecutor, personaId: number, embudoId: number): Promise<OportunidadBase | null> {
  const r = await fila<Record<string, unknown>>(
    ex,
    `${SELECT_BASE} WHERE o.persona_id = ? AND o.embudo_id = ? AND o.eliminado_en IS NULL AND et.resultado = 'abierta' ORDER BY o.actualizado_en DESC, o.id DESC LIMIT 1 FOR UPDATE`,
    [personaId, embudoId],
  );
  return r && aBase(r);
}

export async function crear(
  ex: Ejecutor,
  d: {
    personaId: number;
    embudoId: number;
    etapaId: number;
    operacion: OperacionOportunidad;
    propiedadId: number | null;
    responsableId: number | null;
    sucursalId: number | null;
    titulo: string | null;
    montoEstimado: string | null;
    moneda: Moneda | null;
    creadoPor: number | null;
  },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO oportunidades (persona_id, embudo_id, etapa_id, operacion, propiedad_id, responsable_id, sucursal_id, titulo, monto_estimado, moneda, creado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.personaId, d.embudoId, d.etapaId, d.operacion, d.propiedadId, d.responsableId, d.sucursalId, d.titulo, d.montoEstimado, d.moneda, d.creadoPor],
  );
  return Number(r.insertId);
}

const COLS_TARJETA = `o.id, o.persona_id, pe.nombre, pe.apellido, o.operacion, o.etapa_id, o.propiedad_id, pr.codigo, o.responsable_id, u.nombre AS responsable,
  o.titulo, o.monto_estimado, o.moneda, o.proxima_accion, o.proxima_accion_en, o.creado_en, o.actualizado_en, o.primer_contacto_en, o.cerrada_en,
  (SELECT c.canal FROM consultas c WHERE c.oportunidad_id = o.id ORDER BY c.id LIMIT 1) AS canal`;
const DESDE_TARJETA = `FROM oportunidades o JOIN personas pe ON pe.id = o.persona_id JOIN etapas_embudo et ON et.id = o.etapa_id
  LEFT JOIN propiedades pr ON pr.id = o.propiedad_id LEFT JOIN usuarios u ON u.id = o.responsable_id`;

export interface FilaTarjeta {
  id: number;
  personaId: number;
  nombre: string;
  apellido: string | null;
  operacion: OperacionOportunidad;
  etapaId: number;
  propiedad: { id: number; codigo: string } | null;
  responsable: { id: number; nombre: string } | null;
  titulo: string | null;
  monto: string | null;
  moneda: Moneda | null;
  proximaAccion: string | null;
  proximaAccionEn: string | null;
  canal: Canal | null;
  creadoEn: Date;
  actualizadoEn: Date;
  primerContactoEn: Date | null;
  cerradaEn: Date | null;
}

const aTarjeta = (r: Record<string, unknown>): FilaTarjeta => ({
  id: Number(r.id),
  personaId: Number(r.persona_id),
  nombre: String(r.nombre),
  apellido: s(r.apellido),
  operacion: r.operacion as OperacionOportunidad,
  etapaId: Number(r.etapa_id),
  propiedad: r.propiedad_id === null ? null : { id: Number(r.propiedad_id), codigo: String(r.codigo) },
  responsable: r.responsable_id === null ? null : { id: Number(r.responsable_id), nombre: String(r.responsable) },
  titulo: s(r.titulo),
  monto: s(r.monto_estimado),
  moneda: (r.moneda as Moneda) ?? null,
  proximaAccion: s(r.proxima_accion),
  proximaAccionEn: iso(r.proxima_accion_en),
  canal: (r.canal as Canal) ?? null,
  creadoEn: r.creado_en as Date,
  actualizadoEn: r.actualizado_en as Date,
  primerContactoEn: (r.primer_contacto_en as Date) ?? null,
  cerradaEn: (r.cerrada_en as Date) ?? null,
});

/** Tablero: las abiertas del embudo, y las cerradas de los últimos días (ganadas y perdidas). */
export async function tablero(
  ex: Ejecutor,
  embudoId: number,
  f: { responsableId: number | null; operacion: OperacionOportunidad | null; q: string | null; diasCerradas: number },
  a: AlcanceOportunidades,
): Promise<FilaTarjeta[]> {
  const c = condicionAlcance(a);
  const donde = ['o.embudo_id = ?', 'o.eliminado_en IS NULL', c.sql, "(et.resultado = 'abierta' OR o.cerrada_en >= UTC_TIMESTAMP(3) - INTERVAL ? DAY)"];
  const params: unknown[] = [embudoId, ...c.params, f.diasCerradas];
  if (f.responsableId) {
    donde.push('o.responsable_id = ?');
    params.push(f.responsableId);
  }
  if (f.operacion) {
    donde.push('o.operacion = ?');
    params.push(f.operacion);
  }
  if (f.q) {
    const q = `%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    donde.push("(CONCAT_WS(' ', pe.nombre, pe.apellido) LIKE ? OR pe.email LIKE ? OR pr.codigo LIKE ? OR o.titulo LIKE ?)");
    params.push(q, q, q, q);
  }
  const r = await filas<Record<string, unknown>>(ex, `SELECT ${COLS_TARJETA} ${DESDE_TARJETA} WHERE ${donde.join(' AND ')} ORDER BY o.actualizado_en DESC LIMIT 600`, params);
  return r.map(aTarjeta);
}

export async function tarjeta(ex: Ejecutor, id: number): Promise<FilaTarjeta | null> {
  const r = await fila<Record<string, unknown>>(ex, `SELECT ${COLS_TARJETA} ${DESDE_TARJETA} WHERE o.id = ? AND o.eliminado_en IS NULL`, [id]);
  return r && aTarjeta(r);
}

export async function dePersona(ex: Ejecutor, personaId: number): Promise<(FilaTarjeta & { embudo: ClaveEmbudo; motivoPerdida: string | null; detallePerdida: string | null })[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT ${COLS_TARJETA}, em.clave AS embudo, m.nombre AS motivo, o.detalle_perdida ${DESDE_TARJETA}
       JOIN embudos em ON em.id = o.embudo_id LEFT JOIN motivos m ON m.id = o.motivo_perdida_id
      WHERE o.persona_id = ? AND o.eliminado_en IS NULL
      ORDER BY et.resultado = 'abierta' DESC, o.actualizado_en DESC LIMIT 50`,
    [personaId],
  );
  return r.map((x) => ({ ...aTarjeta(x), embudo: x.embudo as ClaveEmbudo, motivoPerdida: s(x.motivo), detallePerdida: s(x.detalle_perdida) }));
}

export async function cambiarEtapa(ex: Ejecutor, id: number, d: { etapaId: number; cerrada: boolean; motivoId: number | null; detalle: string | null }): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE oportunidades SET etapa_id = ?, cerrada_en = IF(?, COALESCE(cerrada_en, UTC_TIMESTAMP(3)), NULL),
            motivo_perdida_id = ?, detalle_perdida = ? WHERE id = ?`,
    [d.etapaId, d.cerrada ? 1 : 0, d.motivoId, d.detalle, id],
  );
}

export async function asignar(ex: Ejecutor, id: number, responsableId: number | null, sucursalId: number | null): Promise<void> {
  await ejecutar(ex, 'UPDATE oportunidades SET responsable_id = ?, sucursal_id = COALESCE(?, sucursal_id) WHERE id = ?', [responsableId, sucursalId, id]);
}

export async function editar(ex: Ejecutor, id: number, d: { titulo: string | null; operacion: OperacionOportunidad; montoEstimado: string | null; moneda: Moneda | null; proximaAccion: string | null; proximaAccionEn: Date | null }): Promise<void> {
  await ejecutar(ex, 'UPDATE oportunidades SET titulo = ?, operacion = ?, monto_estimado = ?, moneda = ?, proxima_accion = ?, proxima_accion_en = ? WHERE id = ?', [
    d.titulo,
    d.operacion,
    d.montoEstimado,
    d.moneda,
    d.proximaAccion,
    d.proximaAccionEn,
    id,
  ]);
}

/** Marca el primer contacto (cumple el SLA). Devuelve si fue esta vez. */
export async function marcarPrimerContacto(ex: Ejecutor, id: number, en: Date): Promise<boolean> {
  const r = await ejecutar(ex, 'UPDATE oportunidades SET primer_contacto_en = ? WHERE id = ? AND primer_contacto_en IS NULL', [en, id]);
  return r.affectedRows > 0;
}

/** Cualquier movimiento (consulta nueva, mensaje) sube la oportunidad en el tablero. */
export async function tocar(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE oportunidades SET actualizado_en = UTC_TIMESTAMP(3) WHERE id = ?', [id]);
}

export async function registrarCambio(
  ex: Ejecutor,
  d: { oportunidadId: number; tipo: 'etapa' | 'responsable' | 'monto'; etapaAnterior?: number | null; etapaNueva?: number | null; responsableAnterior?: number | null; responsableNuevo?: number | null; monto?: string | null; moneda?: string | null; usuarioId: number | null },
): Promise<void> {
  await ejecutar(
    ex,
    `INSERT INTO oportunidad_historial (oportunidad_id, tipo, etapa_anterior_id, etapa_nueva_id, responsable_anterior_id, responsable_nuevo_id, monto, moneda, usuario_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.oportunidadId, d.tipo, d.etapaAnterior ?? null, d.etapaNueva ?? null, d.responsableAnterior ?? null, d.responsableNuevo ?? null, d.monto ?? null, d.moneda ?? null, d.usuarioId],
  );
}

export async function historial(ex: Ejecutor, oportunidadId: number): Promise<CambioOportunidad[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT h.tipo, ea.nombre AS etapa_ant, en.nombre AS etapa_nueva, ua.nombre AS resp_ant, un.nombre AS resp_nuevo, h.monto, h.moneda, u.nombre AS usuario, h.creado_en
       FROM oportunidad_historial h
       LEFT JOIN etapas_embudo ea ON ea.id = h.etapa_anterior_id LEFT JOIN etapas_embudo en ON en.id = h.etapa_nueva_id
       LEFT JOIN usuarios ua ON ua.id = h.responsable_anterior_id LEFT JOIN usuarios un ON un.id = h.responsable_nuevo_id
       LEFT JOIN usuarios u ON u.id = h.usuario_id
      WHERE h.oportunidad_id = ? ORDER BY h.id DESC LIMIT 50`,
    [oportunidadId],
  );
  return r.map((x) => ({
    tipo: x.tipo as CambioOportunidad['tipo'],
    detalle:
      x.tipo === 'etapa'
        ? x.etapa_ant
          ? `${x.etapa_ant} → ${x.etapa_nueva}`
          : `Entró en ${x.etapa_nueva}`
        : x.tipo === 'responsable'
          ? x.resp_nuevo
            ? x.resp_ant
              ? `${x.resp_ant} → ${x.resp_nuevo}`
              : `Asignada a ${x.resp_nuevo}`
            : 'Sin responsable'
          : `Monto: ${x.moneda ?? ''} ${x.monto ?? '—'}`.trim(),
    usuario: s(x.usuario),
    en: (x.creado_en as Date).toISOString(),
  }));
}

// ── Búsqueda activa (qué busca la persona) ───────────────────────────────────

export async function busquedasDe(ex: Ejecutor, oportunidades: number[]): Promise<Map<number, BusquedaActiva & { id: number }>> {
  const m = new Map<number, BusquedaActiva & { id: number }>();
  if (!oportunidades.length) return m;
  const marcas = oportunidades.map(() => '?').join(',');
  const bs = await filas<Record<string, unknown>>(
    ex,
    `SELECT b.id, b.oportunidad_id, b.operacion, b.moneda, b.precio_minimo, b.precio_maximo, b.ambientes_min, b.dormitorios_min,
            b.banos_min, b.cocheras_min, b.sup_min_m2, b.expensas_maximas, b.amenities, b.comentarios
       FROM busquedas_activas b WHERE b.oportunidad_id IN (${marcas}) AND b.activa = 1 ORDER BY b.id`,
    oportunidades,
  );
  if (!bs.length) return m;
  const ids = bs.map((b) => Number(b.id));
  const marcasB = ids.map(() => '?').join(',');
  const tipos = await filas<{ busqueda_id: number; id: number; nombre: string }>(
    ex,
    `SELECT bt.busqueda_id, t.id, t.nombre FROM busqueda_activa_tipos bt JOIN tipos_propiedad t ON t.id = bt.tipo_propiedad_id WHERE bt.busqueda_id IN (${marcasB}) ORDER BY t.orden, t.nombre`,
    ids,
  );
  const ubic = await filas<{ busqueda_id: number; id: number; nombre: string }>(
    ex,
    `SELECT bu.busqueda_id, u.id, u.nombre FROM busqueda_activa_ubicaciones bu JOIN ubicaciones u ON u.id = bu.ubicacion_id WHERE bu.busqueda_id IN (${marcasB}) ORDER BY u.nombre`,
    ids,
  );
  for (const b of bs) {
    const id = Number(b.id);
    m.set(Number(b.oportunidad_id), {
      id,
      operacion: b.operacion as Operacion,
      moneda: b.moneda as Moneda,
      precioMinimo: s(b.precio_minimo),
      precioMaximo: s(b.precio_maximo),
      ambientesMin: n(b.ambientes_min),
      dormitorios: n(b.dormitorios_min),
      banosMin: n(b.banos_min),
      cocherasMin: n(b.cocheras_min),
      supMin: s(b.sup_min_m2),
      expensasMax: s(b.expensas_maximas),
      amenities: ((typeof b.amenities === 'string' ? JSON.parse(b.amenities) : b.amenities) as string[] | null) ?? [],
      comentarios: s(b.comentarios),
      tipos: tipos.filter((t) => Number(t.busqueda_id) === id).map((t) => ({ id: Number(t.id), nombre: t.nombre })),
      ubicaciones: ubic.filter((u) => Number(u.busqueda_id) === id).map((u) => ({ id: Number(u.id), nombre: u.nombre })),
    });
  }
  return m;
}

export async function guardarBusqueda(
  ex: Ejecutor,
  d: { personaId: number; oportunidadId: number } & DatosBusqueda,
): Promise<number> {
  const previa = await fila<{ id: number }>(ex, 'SELECT id FROM busquedas_activas WHERE oportunidad_id = ? AND activa = 1 ORDER BY id LIMIT 1 FOR UPDATE', [d.oportunidadId]);
  const valores = [d.operacion, d.moneda, d.precioMinimo, d.precioMaximo, d.ambientesMin, d.dormitorios, d.banosMin, d.cocherasMin, d.supMin, d.expensasMax, d.amenities.length ? JSON.stringify(d.amenities) : null, d.comentarios];
  let id: number;
  if (previa) {
    id = Number(previa.id);
    await ejecutar(ex, `UPDATE busquedas_activas SET operacion = ?, moneda = ?, precio_minimo = ?, precio_maximo = ?, ambientes_min = ?, dormitorios_min = ?,
              banos_min = ?, cocheras_min = ?, sup_min_m2 = ?, expensas_maximas = ?, amenities = ?, comentarios = ? WHERE id = ?`, [...valores, id]);
    await ejecutar(ex, 'DELETE FROM busqueda_activa_tipos WHERE busqueda_id = ?', [id]);
    await ejecutar(ex, 'DELETE FROM busqueda_activa_ubicaciones WHERE busqueda_id = ?', [id]);
  } else {
    const r = await ejecutar(
      ex,
      `INSERT INTO busquedas_activas (persona_id, oportunidad_id, operacion, moneda, precio_minimo, precio_maximo, ambientes_min, dormitorios_min,
                                      banos_min, cocheras_min, sup_min_m2, expensas_maximas, amenities, comentarios)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.personaId, d.oportunidadId, ...valores],
    );
    id = Number(r.insertId);
  }
  for (const t of d.tipos) await ejecutar(ex, 'INSERT INTO busqueda_activa_tipos (busqueda_id, tipo_propiedad_id) VALUES (?, ?)', [id, t]);
  for (const u of d.ubicaciones) await ejecutar(ex, 'INSERT INTO busqueda_activa_ubicaciones (busqueda_id, ubicacion_id) VALUES (?, ?)', [id, u]);
  return id;
}

/** Lo que se guarda de "Qué busca". */
export interface DatosBusqueda {
  operacion: Operacion;
  moneda: Moneda;
  precioMinimo: string | null;
  precioMaximo: string | null;
  ambientesMin: number | null;
  dormitorios: number | null;
  banosMin: number | null;
  cocherasMin: number | null;
  supMin: string | null;
  expensasMax: string | null;
  amenities: string[];
  comentarios: string | null;
  tipos: number[];
  ubicaciones: number[];
}

/** Las claves existen entre los amenities activos. */
export async function amenitiesValidos(ex: Ejecutor, claves: string[]): Promise<boolean> {
  if (!claves.length) return true;
  const r = await fila<{ c: number }>(ex, `SELECT COUNT(*) AS c FROM amenities WHERE activo = 1 AND clave IN (${claves.map(() => '?').join(',')})`, claves);
  return Number(r?.c) === claves.length;
}

export async function tiposValidos(ex: Ejecutor, ids: number[]): Promise<boolean> {
  if (!ids.length) return true;
  const r = await fila<{ c: number }>(ex, `SELECT COUNT(*) AS c FROM tipos_propiedad WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
  return Number(r?.c) === ids.length;
}

export async function ubicacionesValidas(ex: Ejecutor, ids: number[]): Promise<boolean> {
  if (!ids.length) return true;
  const r = await fila<{ c: number }>(ex, `SELECT COUNT(*) AS c FROM ubicaciones WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
  return Number(r?.c) === ids.length;
}

// ── Consultas ────────────────────────────────────────────────────────────────

export async function crearConsulta(
  ex: Ejecutor,
  d: {
    personaId: number;
    oportunidadId: number | null;
    propiedadId: number | null;
    tipo: TipoConsulta;
    canal: Canal;
    mensaje: string | null;
    utm: { fuente: string | null; medio: string | null; campana: string | null };
    integracionId: number | null;
    cuentaId: number | null;
    registradoPor: number | null;
    ip: string | null;
  },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO consultas (persona_id, oportunidad_id, propiedad_id, tipo, canal, mensaje, utm_fuente, utm_medio, utm_campana, integracion_id, cuenta_id, registrado_por, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.personaId, d.oportunidadId, d.propiedadId, d.tipo, d.canal, d.mensaje, d.utm.fuente, d.utm.medio, d.utm.campana, d.integracionId, d.cuentaId, d.registradoPor, d.ip],
  );
  return Number(r.insertId);
}

/** Consultas desde una IP en los últimos minutos (límite antispam del portal). */
export async function consultasDesdeIp(ex: Ejecutor, ip: string, minutos: number): Promise<number> {
  const r = await fila<{ c: number }>(ex, "SELECT COUNT(*) AS c FROM consultas WHERE ip = ? AND canal = 'web' AND creado_en >= UTC_TIMESTAMP(3) - INTERVAL ? MINUTE", [ip, minutos]);
  return Number(r?.c ?? 0);
}

export async function consultasDePersona(ex: Ejecutor, personaId: number): Promise<ConsultaFicha[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT c.id, c.tipo, c.canal, c.mensaje, c.propiedad_id, p.codigo, c.oportunidad_id, t.nombre AS integracion, c.creado_en
       FROM consultas c LEFT JOIN propiedades p ON p.id = c.propiedad_id LEFT JOIN tokens_api t ON t.id = c.integracion_id
      WHERE c.persona_id = ? ORDER BY c.id DESC LIMIT 50`,
    [personaId],
  );
  return r.map((x) => ({
    id: Number(x.id),
    tipo: x.tipo as TipoConsulta,
    canal: x.canal as Canal,
    mensaje: s(x.mensaje),
    propiedad: x.propiedad_id === null ? null : { id: Number(x.propiedad_id), codigo: String(x.codigo) },
    oportunidadId: n(x.oportunidad_id),
    integracion: s(x.integracion),
    en: (x.creado_en as Date).toISOString(),
  }));
}

// ── Interacciones ────────────────────────────────────────────────────────────

/** Registra la interacción. Con externo_id repetido (el mismo mensaje dos veces) no hace nada y devuelve null. */
export async function crearInteraccion(
  ex: Ejecutor,
  d: { personaId: number; oportunidadId: number | null; propiedadId: number | null; tipo: TipoInteraccion; direccion: Direccion; resumen: string; externoId?: string | null; usuarioId: number | null; integracionId?: number | null; ocurrioEn?: Date | null },
): Promise<number | null> {
  try {
    const r = await ejecutar(
      ex,
      `INSERT INTO interacciones (persona_id, oportunidad_id, propiedad_id, tipo, direccion, resumen, externo_id, usuario_id, integracion_id, ocurrio_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, UTC_TIMESTAMP(3)))`,
      [d.personaId, d.oportunidadId, d.propiedadId, d.tipo, d.direccion, d.resumen, d.externoId ?? null, d.usuarioId, d.integracionId ?? null, d.ocurrioEn ?? null],
    );
    return Number(r.insertId);
  } catch (e) {
    if (d.externoId && (e as { code?: string }).code === 'ER_DUP_ENTRY') return null;
    throw e;
  }
}

export async function interaccionesDePersona(ex: Ejecutor, personaId: number, limite = 100): Promise<Interaccion[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT i.id, i.tipo, i.direccion, i.resumen, i.ocurrio_en, u.nombre AS usuario, t.nombre AS integracion, i.oportunidad_id, i.propiedad_id, p.codigo
       FROM interacciones i LEFT JOIN usuarios u ON u.id = i.usuario_id LEFT JOIN tokens_api t ON t.id = i.integracion_id LEFT JOIN propiedades p ON p.id = i.propiedad_id
      WHERE i.persona_id = ? ORDER BY i.ocurrio_en DESC, i.id DESC LIMIT ${Math.min(300, Math.max(1, limite))}`,
    [personaId],
  );
  return r.map((x) => ({
    id: Number(x.id),
    tipo: x.tipo as TipoInteraccion,
    direccion: x.direccion as Direccion,
    resumen: String(x.resumen),
    ocurrioEn: (x.ocurrio_en as Date).toISOString(),
    usuario: s(x.usuario),
    integracion: s(x.integracion),
    oportunidadId: n(x.oportunidad_id),
    propiedad: x.propiedad_id === null ? null : { id: Number(x.propiedad_id), codigo: String(x.codigo) },
  }));
}

// ── Tareas ───────────────────────────────────────────────────────────────────

const COLS_TAREA = `t.id, t.titulo, t.detalle, t.responsable_id, ur.nombre AS responsable, t.vence_en, t.prioridad, t.estado, t.origen,
  t.persona_id, CONCAT_WS(' ', pe.nombre, pe.apellido) AS persona, t.oportunidad_id, t.propiedad_id, p.codigo, t.hecha_en`;
const DESDE_TAREA = `FROM tareas t JOIN usuarios ur ON ur.id = t.responsable_id LEFT JOIN personas pe ON pe.id = t.persona_id LEFT JOIN propiedades p ON p.id = t.propiedad_id`;

const aTarea = (x: Record<string, unknown>): Tarea => ({
  id: Number(x.id),
  titulo: String(x.titulo),
  detalle: s(x.detalle),
  responsable: { id: Number(x.responsable_id), nombre: String(x.responsable) },
  venceEn: iso(x.vence_en),
  prioridad: x.prioridad as Prioridad,
  estado: x.estado as Tarea['estado'],
  origen: x.origen as Tarea['origen'],
  persona: x.persona_id === null ? null : { id: Number(x.persona_id), nombre: String(x.persona) },
  oportunidadId: n(x.oportunidad_id),
  propiedad: x.propiedad_id === null ? null : { id: Number(x.propiedad_id), codigo: String(x.codigo) },
  hechaEn: iso(x.hecha_en),
});

export async function crearTarea(
  ex: Ejecutor,
  d: { titulo: string; detalle: string | null; responsableId: number; venceEn: Date | null; prioridad: Prioridad; personaId: number | null; oportunidadId: number | null; propiedadId: number | null; origen: Tarea['origen']; creadoPor: number | null },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO tareas (titulo, detalle, responsable_id, vence_en, prioridad, persona_id, oportunidad_id, propiedad_id, origen, creado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.titulo, d.detalle, d.responsableId, d.venceEn, d.prioridad, d.personaId, d.oportunidadId, d.propiedadId, d.origen, d.creadoPor],
  );
  return Number(r.insertId);
}

export async function tarea(ex: Ejecutor, id: number, paraActualizar = false): Promise<(Tarea & { creadoPor: number | null }) | null> {
  const r = await fila<Record<string, unknown>>(ex, `SELECT ${COLS_TAREA}, t.creado_por ${DESDE_TAREA} WHERE t.id = ?${paraActualizar ? ' FOR UPDATE' : ''}`, [id]);
  return r && { ...aTarea(r), creadoPor: n(r.creado_por) };
}

export async function cambiarEstadoTarea(ex: Ejecutor, id: number, estado: Tarea['estado']): Promise<void> {
  await ejecutar(ex, "UPDATE tareas SET estado = ?, hecha_en = IF(? = 'hecha', UTC_TIMESTAMP(3), NULL) WHERE id = ?", [estado, estado, id]);
}

export async function tareasDePersona(ex: Ejecutor, personaId: number): Promise<Tarea[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT ${COLS_TAREA} ${DESDE_TAREA} WHERE t.persona_id = ? ORDER BY t.estado = 'pendiente' DESC, t.vence_en IS NULL, t.vence_en, t.id DESC LIMIT 50`,
    [personaId],
  );
  return r.map(aTarea);
}

/** Pendientes de alguien: vencidas, de hoy y próximas (las primeras 50). */
export async function tareasPendientesDe(ex: Ejecutor, usuarioId: number): Promise<Tarea[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT ${COLS_TAREA} ${DESDE_TAREA} WHERE t.responsable_id = ? AND t.estado = 'pendiente'
      ORDER BY t.vence_en IS NULL, t.vence_en, FIELD(t.prioridad, 'alta', 'normal', 'baja'), t.id LIMIT 50`,
    [usuarioId],
  );
  return r.map(aTarea);
}

/** Cierra las tareas del SLA de esa oportunidad cuando se hace el primer contacto. */
export async function cerrarTareasSla(ex: Ejecutor, oportunidadId: number): Promise<void> {
  await ejecutar(ex, "UPDATE tareas SET estado = 'hecha', hecha_en = UTC_TIMESTAMP(3) WHERE oportunidad_id = ? AND origen = 'sla' AND estado = 'pendiente'", [oportunidadId]);
}

// ── SLA ──────────────────────────────────────────────────────────────────────

/** Oportunidades abiertas, sin primer contacto, que pasaron el plazo y todavía no tienen la tarea del SLA. */
export async function slaVencidosSinTarea(ex: Ejecutor, minutos: number): Promise<{ id: number; personaId: number; persona: string; responsableId: number | null; sucursalId: number | null; propiedadId: number | null; embudo: ClaveEmbudo }[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT o.id, o.persona_id, CONCAT_WS(' ', pe.nombre, pe.apellido) AS persona, o.responsable_id, o.sucursal_id, o.propiedad_id, em.clave AS embudo
       FROM oportunidades o JOIN etapas_embudo et ON et.id = o.etapa_id JOIN embudos em ON em.id = o.embudo_id JOIN personas pe ON pe.id = o.persona_id
      WHERE o.primer_contacto_en IS NULL AND o.cerrada_en IS NULL AND o.eliminado_en IS NULL AND et.resultado = 'abierta'
        AND o.creado_en <= UTC_TIMESTAMP(3) - INTERVAL ? MINUTE
        AND EXISTS (SELECT 1 FROM consultas c WHERE c.oportunidad_id = o.id)
        AND NOT EXISTS (SELECT 1 FROM tareas t WHERE t.oportunidad_id = o.id AND t.origen = 'sla')
      ORDER BY o.creado_en LIMIT 100`,
    [minutos],
  );
  return r.map((x) => ({
    id: Number(x.id),
    personaId: Number(x.persona_id),
    persona: String(x.persona),
    responsableId: n(x.responsable_id),
    sucursalId: n(x.sucursal_id),
    propiedadId: n(x.propiedad_id),
    embudo: x.embudo as ClaveEmbudo,
  }));
}

/** ¿Esta oportunidad tiene ya la tarea del SLA? (con bloqueo, dentro de la transacción del worker). */
export async function tieneTareaSla(ex: Ejecutor, oportunidadId: number): Promise<boolean> {
  return !!(await fila(ex, "SELECT 1 AS ok FROM tareas WHERE oportunidad_id = ? AND origen = 'sla' LIMIT 1", [oportunidadId]));
}

// ── Asignación ───────────────────────────────────────────────────────────────

/** Equipo que puede atender oportunidades: usuarios activos (no soporte) con permiso para editarlas. */
export async function agentes(ex: Ejecutor): Promise<{ id: number; nombre: string; sucursalId: number }[]> {
  const r = await filas<{ id: number; nombre: string; sucursal_id: number }>(
    ex,
    `SELECT DISTINCT u.id, u.nombre, u.sucursal_id FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND u.es_soporte = 0 AND rp.permiso_clave = 'oportunidades.editar' ORDER BY u.nombre`,
  );
  return r.map((x) => ({ id: Number(x.id), nombre: x.nombre, sucursalId: Number(x.sucursal_id) }));
}

export async function reglas(ex: Ejecutor): Promise<ReglaAsignacion[]> {
  const r = await filas<Record<string, unknown>>(ex, 'SELECT * FROM reglas_asignacion ORDER BY orden, id');
  return r.map((x) => ({
    id: Number(x.id),
    orden: Number(x.orden),
    embudoId: n(x.embudo_id),
    canal: (x.canal as Canal) ?? null,
    operacion: (x.operacion as Operacion) ?? null,
    tipoPropiedadId: n(x.tipo_propiedad_id),
    ubicacionId: n(x.ubicacion_id),
    sucursalId: n(x.sucursal_id),
    responsableId: Number(x.responsable_id),
    activa: Number(x.activa) === 1,
  }));
}

export async function reemplazarReglas(ex: Ejecutor, lista: Omit<ReglaAsignacion, 'id' | 'orden'>[]): Promise<void> {
  await ejecutar(ex, 'DELETE FROM reglas_asignacion');
  let orden = 1;
  for (const r of lista) {
    await ejecutar(
      ex,
      'INSERT INTO reglas_asignacion (orden, embudo_id, canal, operacion, tipo_propiedad_id, ubicacion_id, sucursal_id, responsable_id, activa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [orden++, r.embudoId, r.canal, r.operacion, r.tipoPropiedadId, r.ubicacionId, r.sucursalId, r.responsableId, r.activa ? 1 : 0],
    );
  }
}

/** La ubicación y todas las que la contienen (barrio → localidad → partido → provincia). */
export async function ubicacionYAncestros(ex: Ejecutor, ubicacionId: number | null): Promise<number[]> {
  if (!ubicacionId) return [];
  const r = await filas<{ id: number }>(
    ex,
    `WITH RECURSIVE arriba (id, padre_id, nivel) AS (
       SELECT id, padre_id, 0 FROM ubicaciones WHERE id = ?
       UNION ALL SELECT u.id, u.padre_id, a.nivel + 1 FROM ubicaciones u JOIN arriba a ON u.id = a.padre_id WHERE a.nivel < 10)
     SELECT id FROM arriba`,
    [ubicacionId],
  );
  return r.map((x) => Number(x.id));
}

/** Último usuario del reparto rotativo de la sucursal, con bloqueo (dos consultas a la vez no reciben el mismo turno). */
export async function ultimoRotativo(ex: Ejecutor, sucursalId: number): Promise<number | null> {
  await ejecutar(ex, 'INSERT IGNORE INTO asignacion_rotativa (sucursal_id) VALUES (?)', [sucursalId]);
  const r = await fila<{ u: number | null }>(ex, 'SELECT ultimo_usuario_id AS u FROM asignacion_rotativa WHERE sucursal_id = ? FOR UPDATE', [sucursalId]);
  return n(r?.u);
}

export async function guardarRotativo(ex: Ejecutor, sucursalId: number, usuarioId: number): Promise<void> {
  await ejecutar(ex, 'UPDATE asignacion_rotativa SET ultimo_usuario_id = ? WHERE sucursal_id = ?', [usuarioId, sucursalId]);
}

/** Lo que hace falta de la propiedad consultada para asignar y armar la oportunidad. */
export async function propiedadParaConsulta(
  ex: Ejecutor,
  d: { id?: number; codigo?: string },
): Promise<{ id: number; codigo: string; captadorId: number | null; responsableId: number | null; sucursalId: number; tipoId: number; ubicacionId: number; operaciones: Operacion[] } | null> {
  const r = await fila<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.codigo, p.captador_id, p.responsable_id, p.sucursal_id, p.tipo_propiedad_id, p.ubicacion_id,
            (SELECT GROUP_CONCAT(po.operacion ORDER BY FIELD(po.operacion, 'venta', 'alquiler', 'alquiler_temporario')) FROM propiedad_operaciones po WHERE po.propiedad_id = p.id) AS ops
       FROM propiedades p WHERE ${d.id ? 'p.id = ?' : 'p.codigo = ?'} AND p.eliminado_en IS NULL`,
    [d.id ?? d.codigo],
  );
  if (!r) return null;
  return {
    id: Number(r.id),
    codigo: String(r.codigo),
    captadorId: n(r.captador_id),
    responsableId: n(r.responsable_id),
    sucursalId: Number(r.sucursal_id),
    tipoId: Number(r.tipo_propiedad_id),
    ubicacionId: Number(r.ubicacion_id),
    operaciones: r.ops ? (String(r.ops).split(',') as Operacion[]) : [],
  };
}

/** Aviso en la campana para varias personas del equipo (sin repetir). */
export async function notificar(ex: Ejecutor, usuarios: (number | null)[], d: { tipo: string; titulo: string; cuerpo: string | null; enlace: string | null }): Promise<void> {
  for (const u of new Set(usuarios.filter((x): x is number => x !== null))) {
    await ejecutar(ex, 'INSERT INTO notificaciones (usuario_id, tipo, titulo, cuerpo, enlace) VALUES (?, ?, ?, ?, ?)', [u, d.tipo, d.titulo.slice(0, 160), d.cuerpo?.slice(0, 500) ?? null, d.enlace]);
  }
}

/** Correo de cada usuario activo (para avisarle por correo además de la campana). */
export async function correosDe(ex: Ejecutor, ids: number[]): Promise<{ id: number; nombre: string; email: string }[]> {
  if (!ids.length) return [];
  const r = await filas<{ id: number; nombre: string; email: string }>(ex, `SELECT id, nombre, email FROM usuarios WHERE activo = 1 AND id IN (${ids.map(() => '?').join(',')})`, ids);
  return r.map((x) => ({ ...x, id: Number(x.id) }));
}

/** Quienes supervisan el SLA: usuarios activos que pueden reasignar oportunidades de todos o de la sucursal. */
export async function supervisores(ex: Ejecutor, sucursalId: number | null): Promise<number[]> {
  const r = await filas<{ id: number }>(
    ex,
    `SELECT DISTINCT u.id FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND u.es_soporte = 0 AND rp.permiso_clave = 'oportunidades.asignar'
        AND (rp.alcance = 'todos' OR (rp.alcance = 'sucursal' AND u.sucursal_id = ?))`,
    [sucursalId ?? 1],
  );
  return r.map((x) => Number(x.id));
}

// ── Panel ────────────────────────────────────────────────────────────────────

/** Embudo de demanda de los últimos días: cuántas oportunidades llegaron a cada etapa (o la pasaron). */
export async function resumenEmbudo(ex: Ejecutor, embudoId: number, dias: number, a: AlcanceOportunidades): Promise<{ etapa: string; resultado: ResultadoEtapa; cantidad: number }[]> {
  const c = condicionAlcance(a);
  const r = await filas<{ nombre: string; resultado: ResultadoEtapa; orden: number; c: number }>(
    ex,
    `SELECT et.nombre, et.resultado, et.orden,
            (SELECT COUNT(*) FROM oportunidades o JOIN etapas_embudo eo ON eo.id = o.etapa_id
              WHERE o.embudo_id = ? AND o.eliminado_en IS NULL AND o.creado_en >= UTC_TIMESTAMP(3) - INTERVAL ? DAY AND ${c.sql}
                AND (eo.id = et.id OR (et.resultado = 'abierta' AND (eo.resultado = 'ganada' OR (eo.resultado = 'abierta' AND eo.orden > et.orden))))) AS c
       FROM etapas_embudo et WHERE et.embudo_id = ? AND et.activa = 1 ORDER BY et.orden`,
    [embudoId, dias, ...c.params, embudoId],
  );
  return r.map((x) => ({ etapa: x.nombre, resultado: x.resultado, cantidad: Number(x.c) }));
}

/** Minutos promedio hasta el primer contacto (oportunidades que entraron por una consulta en esos días). */
export async function promedioPrimeraRespuesta(ex: Ejecutor, dias: number, a: AlcanceOportunidades): Promise<number | null> {
  const c = condicionAlcance(a);
  const r = await fila<{ m: number | null }>(
    ex,
    `SELECT AVG(TIMESTAMPDIFF(SECOND, o.creado_en, o.primer_contacto_en)) / 60 AS m FROM oportunidades o
      WHERE o.primer_contacto_en IS NOT NULL AND o.creado_en >= UTC_TIMESTAMP(3) - INTERVAL ? DAY AND o.eliminado_en IS NULL AND ${c.sql}
        AND EXISTS (SELECT 1 FROM consultas cq WHERE cq.oportunidad_id = o.id)`,
    [dias, ...c.params],
  );
  return r?.m === null || r?.m === undefined ? null : Math.round(Number(r.m));
}

/** Oportunidades abiertas sin primer contacto dentro del alcance (para el panel). */
export async function sinContactar(ex: Ejecutor, a: AlcanceOportunidades): Promise<FilaTarjeta[]> {
  const c = condicionAlcance(a);
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT ${COLS_TARJETA} ${DESDE_TARJETA}
      WHERE o.primer_contacto_en IS NULL AND o.cerrada_en IS NULL AND o.eliminado_en IS NULL AND et.resultado = 'abierta' AND ${c.sql}
        AND EXISTS (SELECT 1 FROM consultas cq WHERE cq.oportunidad_id = o.id)
      ORDER BY o.creado_en LIMIT 20`,
    c.params,
  );
  return r.map(aTarjeta);
}
