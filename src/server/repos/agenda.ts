import 'server-only';
import type { CanalEnvio, Candidata, Enviada, EstadoVisita, Reaccion, Visita } from '@/dominio/agenda';
import { ESTADOS_ACTIVOS } from '@/dominio/agenda';
import { nombreCompleto } from '@/dominio/crm';
import { ESTADOS_PORTAL } from '@/dominio/portal-busqueda';
import { precioTexto, type Moneda, type Operacion, type Periodo } from '@/dominio/propiedades';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// Agenda de visitas y propiedades enviadas (migraciones 008 y 015).

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown) => (v ? new Date(v as string | Date).toISOString() : null);
const ACTIVOS_SQL = ESTADOS_ACTIVOS.map((e) => `'${e}'`).join(', ');

export type AlcanceAgenda = { tipo: 'todos' } | { tipo: 'sucursal'; sucursalId: number } | { tipo: 'propios'; usuarioId: number };

function condicion(a: AlcanceAgenda): { sql: string; params: unknown[] } {
  if (a.tipo === 'todos') return { sql: '1 = 1', params: [] };
  if (a.tipo === 'sucursal') return { sql: 'ua.sucursal_id = ?', params: [a.sucursalId] };
  return { sql: '(v.agente_id = ? OR v.creado_por = ?)', params: [a.usuarioId, a.usuarioId] };
}

// ── Visitas ──────────────────────────────────────────────────────────────────

export interface VisitaBase {
  id: number;
  propiedadId: number;
  personaId: number;
  oportunidadId: number | null;
  agenteId: number;
  agenteSucursalId: number;
  creadoPor: number | null;
  inicio: Date;
  fin: Date;
  estado: EstadoVisita;
  recordatorioEnviadoEn: Date | null;
  tokenVence: Date | null;
}

const SELECT_VISITA = `
  SELECT v.*, ua.nombre AS agente_nombre, ua.sucursal_id AS agente_sucursal,
         p.codigo, p.titulo, CONCAT_WS(' ', p.calle, p.altura) AS direccion, p.piso, p.depto,
         pe.nombre AS persona_nombre, pe.apellido AS persona_apellido, pe.telefono AS persona_telefono, pe.email AS persona_email,
         m.nombre AS motivo, ub.nombre AS zona
    FROM visitas v
    JOIN usuarios ua ON ua.id = v.agente_id
    JOIN propiedades p ON p.id = v.propiedad_id
    JOIN ubicaciones ub ON ub.id = p.ubicacion_id
    JOIN personas pe ON pe.id = v.persona_id
    LEFT JOIN motivos m ON m.id = v.motivo_cancelacion_id`;

function aBase(r: Record<string, unknown>): VisitaBase {
  return {
    id: Number(r.id),
    propiedadId: Number(r.propiedad_id),
    personaId: Number(r.persona_id),
    oportunidadId: n(r.oportunidad_id),
    agenteId: Number(r.agente_id),
    agenteSucursalId: Number(r.agente_sucursal),
    creadoPor: n(r.creado_por),
    inicio: new Date(r.inicio as string),
    fin: new Date(r.fin as string),
    estado: r.estado as EstadoVisita,
    recordatorioEnviadoEn: r.recordatorio_enviado_en ? new Date(r.recordatorio_enviado_en as string) : null,
    tokenVence: r.token_vence_en && r.token_hash ? new Date(r.token_vence_en as string) : null,
  };
}

function aVisita(r: Record<string, unknown>): Omit<Visita, 'puede'> {
  const piso = [r.piso ? `piso ${String(r.piso)}` : null, r.depto ? `depto ${String(r.depto)}` : null].filter(Boolean).join(' ');
  const direccion = r.direccion ? `${String(r.direccion)}${piso ? `, ${piso}` : ''}` : null;
  return {
    id: Number(r.id),
    inicio: iso(r.inicio)!,
    fin: iso(r.fin)!,
    estado: r.estado as EstadoVisita,
    propiedad: { id: Number(r.propiedad_id), codigo: String(r.codigo), titulo: (r.titulo as string) ?? null, direccion, zona: String(r.zona) },
    persona: {
      id: Number(r.persona_id),
      nombre: nombreCompleto({ nombre: String(r.persona_nombre), apellido: (r.persona_apellido as string) ?? null }),
      telefono: (r.persona_telefono as string) ?? null,
      email: (r.persona_email as string) ?? null,
    },
    oportunidadId: n(r.oportunidad_id),
    agente: { id: Number(r.agente_id), nombre: String(r.agente_nombre) },
    confirmadaEn: iso(r.confirmada_en),
    canceladaPor: (r.cancelada_por as Visita['canceladaPor']) ?? null,
    motivoCancelacion: (r.motivo as string) ?? null,
    interes: n(r.interes),
    notaInterna: (r.nota_interna as string) ?? null,
    devolucionPropietario: (r.devolucion_propietario as string) ?? null,
  };
}

export async function base(ex: Ejecutor, id: number, paraActualizar = false): Promise<VisitaBase | null> {
  const r = await fila<Record<string, unknown>>(ex, `${SELECT_VISITA} WHERE v.id = ?${paraActualizar ? ' FOR UPDATE' : ''}`, [id]);
  return r ? aBase(r) : null;
}

export async function porId(ex: Ejecutor, id: number): Promise<(Omit<Visita, 'puede'> & { base: VisitaBase }) | null> {
  const r = await fila<Record<string, unknown>>(ex, `${SELECT_VISITA} WHERE v.id = ?`, [id]);
  return r ? { ...aVisita(r), base: aBase(r) } : null;
}

/** Visitas que empiezan en [desde, hasta), según el alcance y, si se pide, de un agente. */
export async function entre(ex: Ejecutor, desde: Date, hasta: Date, a: AlcanceAgenda, agenteId: number | null): Promise<(Omit<Visita, 'puede'> & { base: VisitaBase })[]> {
  const c = condicion(a);
  const r = await filas<Record<string, unknown>>(
    ex,
    `${SELECT_VISITA} WHERE v.inicio >= ? AND v.inicio < ? AND ${c.sql}${agenteId ? ' AND v.agente_id = ?' : ''} ORDER BY v.inicio, v.id`,
    [desde, hasta, ...c.params, ...(agenteId ? [agenteId] : [])],
  );
  return r.map((x) => ({ ...aVisita(x), base: aBase(x) }));
}

export async function dePersona(ex: Ejecutor, personaId: number): Promise<(Omit<Visita, 'puede'> & { base: VisitaBase })[]> {
  const r = await filas<Record<string, unknown>>(ex, `${SELECT_VISITA} WHERE v.persona_id = ? ORDER BY v.inicio DESC, v.id DESC LIMIT 50`, [personaId]);
  return r.map((x) => ({ ...aVisita(x), base: aBase(x) }));
}

/** Terminadas sin devolución, según el alcance (para el panel). */
export async function sinDevolucion(ex: Ejecutor, a: AlcanceAgenda, ahora: Date): Promise<(Omit<Visita, 'puede'> & { base: VisitaBase })[]> {
  const c = condicion(a);
  const r = await filas<Record<string, unknown>>(ex, `${SELECT_VISITA} WHERE v.estado IN (${ACTIVOS_SQL}) AND v.fin < ? AND ${c.sql} ORDER BY v.inicio LIMIT 30`, [ahora, ...c.params]);
  return r.map((x) => ({ ...aVisita(x), base: aBase(x) }));
}

/**
 * Bloquea la fila del agente: dos visitas que se agendan a la vez para la misma persona del equipo
 * se procesan de a una, así el control de superposición no tiene carreras.
 */
export async function bloquearAgente(ex: Ejecutor, agenteId: number): Promise<void> {
  await fila(ex, 'SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [agenteId]);
}

/** La primera visita activa del agente que se pisa con la franja (salvo la que se reprograma). */
export async function superpuesta(ex: Ejecutor, agenteId: number, inicio: Date, fin: Date, salvo: number | null): Promise<{ id: number; inicio: Date; fin: Date; codigo: string; persona: string } | null> {
  const r = await fila<Record<string, unknown>>(
    ex,
    `SELECT v.id, v.inicio, v.fin, p.codigo, pe.nombre, pe.apellido FROM visitas v JOIN propiedades p ON p.id = v.propiedad_id JOIN personas pe ON pe.id = v.persona_id
      WHERE v.agente_id = ? AND v.estado IN (${ACTIVOS_SQL}) AND v.inicio < ? AND v.fin > ?${salvo ? ' AND v.id <> ?' : ''}
      ORDER BY v.inicio LIMIT 1`,
    [agenteId, fin, inicio, ...(salvo ? [salvo] : [])],
  );
  return r
    ? { id: Number(r.id), inicio: new Date(r.inicio as string), fin: new Date(r.fin as string), codigo: String(r.codigo), persona: nombreCompleto({ nombre: String(r.nombre), apellido: (r.apellido as string) ?? null }) }
    : null;
}

export async function crear(
  ex: Ejecutor,
  d: { propiedadId: number; personaId: number; oportunidadId: number | null; agenteId: number; inicio: Date; fin: Date; estado: EstadoVisita; creadoPor: number; notaInterna: string | null },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO visitas (propiedad_id, persona_id, oportunidad_id, agente_id, inicio, fin, estado, confirmada_en, creado_por, nota_interna)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.propiedadId, d.personaId, d.oportunidadId, d.agenteId, d.inicio, d.fin, d.estado, d.estado === 'confirmada' ? new Date() : null, d.creadoPor, d.notaInterna],
  );
  return r.insertId;
}

export async function reprogramar(ex: Ejecutor, id: number, d: { inicio: Date; fin: Date; agenteId: number }): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE visitas SET inicio = ?, fin = ?, agente_id = ?, estado = 'solicitada', confirmada_en = NULL, recordatorio_enviado_en = NULL, token_hash = NULL, token_vence_en = NULL WHERE id = ?`,
    [d.inicio, d.fin, d.agenteId, id],
  );
}

export async function fijarToken(ex: Ejecutor, id: number, tokenHash: string, vence: Date): Promise<void> {
  await ejecutar(ex, 'UPDATE visitas SET token_hash = ?, token_vence_en = ? WHERE id = ?', [tokenHash, vence, id]);
}

export async function confirmar(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, "UPDATE visitas SET estado = 'confirmada', confirmada_en = COALESCE(confirmada_en, CURRENT_TIMESTAMP(3)) WHERE id = ?", [id]);
}

export async function cancelar(ex: Ejecutor, id: number, d: { motivoId: number | null; por: 'interesado' | 'equipo'; nota: string | null }): Promise<void> {
  await ejecutar(
    ex,
    "UPDATE visitas SET estado = 'cancelada', motivo_cancelacion_id = ?, cancelada_por = ?, nota_interna = COALESCE(?, nota_interna), token_hash = NULL WHERE id = ?",
    [d.motivoId, d.por, d.nota, id],
  );
}

export async function guardarResultado(ex: Ejecutor, id: number, d: { estado: 'realizada' | 'ausente'; interes: number | null; notaInterna: string | null; devolucion: string | null; visible: boolean }): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE visitas SET estado = ?, interes = ?, nota_interna = ?, devolucion_propietario = ?, devolucion_visible = ?, resultado_en = CURRENT_TIMESTAMP(3), token_hash = NULL WHERE id = ?`,
    [d.estado, d.interes, d.notaInterna, d.devolucion, d.visible ? 1 : 0, id],
  );
}

/** La visita del enlace del interesado (si el enlace sigue vigente). */
export async function porToken(ex: Ejecutor, hash: string, paraActualizar = false): Promise<(Omit<Visita, 'puede'> & { base: VisitaBase }) | null> {
  const r = await fila<Record<string, unknown>>(ex, `${SELECT_VISITA} WHERE v.token_hash = ? AND v.token_vence_en > CURRENT_TIMESTAMP(3)${paraActualizar ? ' FOR UPDATE' : ''}`, [hash]);
  return r ? { ...aVisita(r), base: aBase(r) } : null;
}

/** Visitas activas que empiezan dentro de las próximas horas y no se recordaron (agendadas con tiempo). */
export async function paraRecordar(ex: Ejecutor, horas: number): Promise<number[]> {
  const r = await filas<{ id: number }>(
    ex,
    `SELECT id FROM visitas WHERE estado IN (${ACTIVOS_SQL}) AND recordatorio_enviado_en IS NULL
        AND inicio > CURRENT_TIMESTAMP(3) AND inicio <= CURRENT_TIMESTAMP(3) + INTERVAL ? HOUR
        AND creado_en <= inicio - INTERVAL 3 HOUR
      ORDER BY inicio LIMIT 200`,
    [horas],
  );
  return r.map((x) => Number(x.id));
}

export async function marcarRecordada(ex: Ejecutor, id: number): Promise<boolean> {
  const r = await ejecutar(ex, 'UPDATE visitas SET recordatorio_enviado_en = CURRENT_TIMESTAMP(3) WHERE id = ? AND recordatorio_enviado_en IS NULL', [id]);
  return r.affectedRows === 1;
}

/** Equipo que puede tener visitas: activos (no soporte) con permiso para gestionarlas. */
export async function agentesAgenda(ex: Ejecutor): Promise<{ id: number; nombre: string; sucursalId: number }[]> {
  const r = await filas<{ id: number; nombre: string; sucursal_id: number }>(
    ex,
    `SELECT DISTINCT u.id, u.nombre, u.sucursal_id FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND u.es_soporte = 0 AND rp.permiso_clave = 'visitas.gestionar' ORDER BY u.nombre`,
  );
  return r.map((x) => ({ id: Number(x.id), nombre: x.nombre, sucursalId: Number(x.sucursal_id) }));
}

export async function motivosCancelacion(ex: Ejecutor): Promise<{ id: number; nombre: string }[]> {
  const r = await filas<{ id: number; nombre: string }>(ex, "SELECT id, nombre FROM motivos WHERE tipo = 'cancelacion_visita' AND activo = 1 ORDER BY orden, nombre");
  return r.map((x) => ({ id: Number(x.id), nombre: x.nombre }));
}

export async function motivoValido(ex: Ejecutor, id: number): Promise<boolean> {
  return !!(await fila(ex, "SELECT 1 FROM motivos WHERE id = ? AND tipo = 'cancelacion_visita' AND activo = 1", [id]));
}

/** Propiedad que se puede visitar: existe, no está dada de baja ni eliminada. */
export async function propiedadVisitable(ex: Ejecutor, id: number): Promise<{ id: number; codigo: string; captadorId: number | null; responsableId: number | null } | null> {
  const r = await fila<Record<string, unknown>>(ex, "SELECT id, codigo, captador_id, responsable_id FROM propiedades WHERE id = ? AND eliminado_en IS NULL AND estado NOT IN ('baja', 'vendida', 'alquilada')", [id]);
  return r ? { id: Number(r.id), codigo: String(r.codigo), captadorId: n(r.captador_id), responsableId: n(r.responsable_id) } : null;
}

/** Para elegir qué se visita: por código, título, calle o zona (no las dadas de baja, vendidas ni alquiladas). */
export async function buscarVisitables(ex: Ejecutor, q: string): Promise<{ id: number; titulo: string; detalle: string }[]> {
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.codigo, COALESCE(p.titulo, CONCAT(t.nombre, ' en ', u.nombre)) AS titulo, u.nombre AS zona, CONCAT_WS(' ', p.calle, p.altura) AS direccion, p.estado
       FROM propiedades p JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id JOIN ubicaciones u ON u.id = p.ubicacion_id
      WHERE p.eliminado_en IS NULL AND p.estado NOT IN ('baja', 'vendida', 'alquilada')
        AND (p.codigo LIKE ? OR p.titulo LIKE ? OR p.calle LIKE ? OR u.nombre LIKE ?)
      ORDER BY p.codigo = ? DESC, p.actualizado_en DESC LIMIT 15`,
    [like, like, like, like, q.toUpperCase()],
  );
  return r.map((x) => ({ id: Number(x.id), titulo: `${String(x.codigo)} · ${String(x.titulo)}`, detalle: [x.direccion || null, x.zona].filter(Boolean).join(' · ') }));
}

// ── Propiedades enviadas ─────────────────────────────────────────────────────

const ESTADOS_PUBLICOS = ESTADOS_PORTAL.map((e) => `'${e}'`).join(', ');
const PUBLICADA = `p.eliminado_en IS NULL AND p.estado IN (${ESTADOS_PUBLICOS}) AND EXISTS (SELECT 1 FROM propiedad_operaciones o WHERE o.propiedad_id = p.id AND o.publicada = 1)`;

/** Precio de la operación publicada que corresponde (o la primera) para mostrar en la lista. */
const PRECIO = (op: string) => `(SELECT CONCAT_WS('|', o.operacion, IFNULL(o.precio, ''), o.moneda, o.periodo_precio, o.precio_visible) FROM propiedad_operaciones o
   WHERE o.propiedad_id = p.id AND o.publicada = 1 ORDER BY o.operacion = ${op} DESC, FIELD(o.operacion, 'venta', 'alquiler', 'alquiler_temporario') LIMIT 1)`;

function precioDe(s: unknown): string {
  if (!s) return 'Consultar';
  const [, precio, moneda, periodo, visible] = String(s).split('|');
  return precioTexto({ precio: precio ? Number(precio) : null, moneda: moneda as Moneda, periodo: (periodo || 'total') as Periodo, precioVisible: visible === '1' });
}

/** Publicadas que coinciden con lo que busca (o con el texto), marcando las que ya se le mandaron. */
export async function candidatas(
  ex: Ejecutor,
  d: { oportunidadId: number; q: string | null; operacion: Operacion | null; tipos: number[]; ubicaciones: number[]; moneda: Moneda | null; precioMaximo: string | null; ambientesMin: number | null },
): Promise<Candidata[]> {
  const where = [PUBLICADA];
  const params: unknown[] = [];
  if (d.q) {
    where.push('(p.codigo LIKE ? OR p.titulo LIKE ? OR u.nombre LIKE ?)');
    const like = `%${d.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    params.push(like, like, like);
  } else {
    if (d.operacion) {
      where.push('EXISTS (SELECT 1 FROM propiedad_operaciones o WHERE o.propiedad_id = p.id AND o.publicada = 1 AND o.operacion = ?' + (d.precioMaximo && d.moneda ? ' AND (o.precio IS NULL OR (o.moneda = ? AND o.precio <= ?))' : '') + ')');
      params.push(d.operacion, ...(d.precioMaximo && d.moneda ? [d.moneda, d.precioMaximo] : []));
    }
    if (d.tipos.length) {
      where.push(`p.tipo_propiedad_id IN (${d.tipos.map(() => '?').join(',')})`);
      params.push(...d.tipos);
    }
    if (d.ubicaciones.length) {
      where.push(`p.ubicacion_id IN (WITH RECURSIVE h AS (SELECT id FROM ubicaciones WHERE id IN (${d.ubicaciones.map(() => '?').join(',')}) UNION ALL SELECT x.id FROM ubicaciones x JOIN h ON x.padre_id = h.id) SELECT id FROM h)`);
      params.push(...d.ubicaciones);
    }
    if (d.ambientesMin) {
      where.push('(p.ambientes IS NULL OR p.ambientes >= ?)');
      params.push(d.ambientesMin);
    }
  }
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.codigo, COALESCE(p.titulo, CONCAT(t.nombre, ' en ', u.nombre)) AS titulo, u.nombre AS ubicacion, ${PRECIO('?')} AS precio,
            EXISTS (SELECT 1 FROM propiedades_enviadas e WHERE e.oportunidad_id = ? AND e.propiedad_id = p.id) AS ya
       FROM propiedades p JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id JOIN ubicaciones u ON u.id = p.ubicacion_id
      WHERE ${where.join(' AND ')}
      ORDER BY ya, p.destacada DESC, COALESCE(p.publicada_en, p.creado_en) DESC LIMIT 30`,
    [d.operacion ?? 'venta', d.oportunidadId, ...params],
  );
  return r.map((x) => ({ id: Number(x.id), codigo: String(x.codigo), titulo: String(x.titulo), ubicacion: String(x.ubicacion), precio: precioDe(x.precio), yaEnviada: Number(x.ya) === 1 }));
}

/** De la lista, las que están publicadas (solo esas se pueden mandar). */
export async function publicadasDe(ex: Ejecutor, ids: number[]): Promise<{ id: number; codigo: string }[]> {
  if (!ids.length) return [];
  const r = await filas<{ id: number; codigo: string }>(ex, `SELECT p.id, p.codigo FROM propiedades p WHERE p.id IN (${ids.map(() => '?').join(',')}) AND ${PUBLICADA}`, ids);
  return r.map((x) => ({ id: Number(x.id), codigo: x.codigo }));
}

export async function crearSeleccion(ex: Ejecutor, d: { oportunidadId: number; canal: CanalEnvio; mensaje: string | null; tokenHash: string; venceEn: Date; enviadaPor: number }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO selecciones (oportunidad_id, canal, mensaje, token_hash, vence_en, enviada_por) VALUES (?, ?, ?, ?, ?, ?)', [
    d.oportunidadId,
    d.canal,
    d.mensaje,
    d.tokenHash,
    d.venceEn,
    d.enviadaPor,
  ]);
  return r.insertId;
}

/** Agrega la propiedad a la selección. Si ya se le había mandado, pasa a esta selección y conserva la reacción. */
export async function enviar(ex: Ejecutor, d: { oportunidadId: number; propiedadId: number; seleccionId: number; canal: CanalEnvio; enviadaPor: number }): Promise<void> {
  await ejecutar(
    ex,
    `INSERT INTO propiedades_enviadas (oportunidad_id, propiedad_id, seleccion_id, canal, enviada_por) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE seleccion_id = VALUES(seleccion_id), canal = VALUES(canal), enviada_por = VALUES(enviada_por), enviada_en = CURRENT_TIMESTAMP(3)`,
    [d.oportunidadId, d.propiedadId, d.seleccionId, d.canal, d.enviadaPor],
  );
}

export async function enviadasDe(ex: Ejecutor, oportunidades: number[]): Promise<Map<number, Enviada[]>> {
  const m = new Map<number, Enviada[]>();
  if (!oportunidades.length) return m;
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT e.*, p.codigo, p.titulo, u.nombre AS por FROM propiedades_enviadas e JOIN propiedades p ON p.id = e.propiedad_id LEFT JOIN usuarios u ON u.id = e.enviada_por
      WHERE e.oportunidad_id IN (${oportunidades.map(() => '?').join(',')}) ORDER BY e.enviada_en DESC, e.id DESC`,
    oportunidades,
  );
  for (const x of r) {
    const k = Number(x.oportunidad_id);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push({
      propiedad: { id: Number(x.propiedad_id), codigo: String(x.codigo), titulo: (x.titulo as string) ?? null },
      canal: x.canal as CanalEnvio,
      enviadaEn: iso(x.enviada_en)!,
      vistaEn: iso(x.vista_en),
      reaccion: x.reaccion as Reaccion,
      reaccionEn: iso(x.reaccion_en),
      enviadaPor: (x.por as string) ?? null,
    });
  }
  return m;
}

export interface SeleccionBase {
  id: number;
  oportunidadId: number;
  personaId: number;
  persona: string;
  responsableId: number | null;
  agente: string | null;
  mensaje: string | null;
  enviadaEn: Date;
  vistaEn: Date | null;
}

/** La selección del enlace, si sigue vigente. */
export async function seleccionPorToken(ex: Ejecutor, hash: string, paraActualizar = false): Promise<SeleccionBase | null> {
  const r = await fila<Record<string, unknown>>(
    ex,
    `SELECT s.id, s.oportunidad_id, s.mensaje, s.enviada_en, s.vista_en, o.persona_id, o.responsable_id, pe.nombre, u.nombre AS agente
       FROM selecciones s JOIN oportunidades o ON o.id = s.oportunidad_id JOIN personas pe ON pe.id = o.persona_id LEFT JOIN usuarios u ON u.id = COALESCE(o.responsable_id, s.enviada_por)
      WHERE s.token_hash = ? AND s.vence_en > CURRENT_TIMESTAMP(3)${paraActualizar ? ' FOR UPDATE' : ''}`,
    [hash],
  );
  if (!r) return null;
  return {
    id: Number(r.id),
    oportunidadId: Number(r.oportunidad_id),
    personaId: Number(r.persona_id),
    persona: String(r.nombre),
    responsableId: n(r.responsable_id),
    agente: (r.agente as string) ?? null,
    mensaje: (r.mensaje as string) ?? null,
    enviadaEn: new Date(r.enviada_en as string),
    vistaEn: r.vista_en ? new Date(r.vista_en as string) : null,
  };
}

/** Propiedades de la selección (todas, publicadas o no) con su reacción. */
export async function propiedadesDeSeleccion(ex: Ejecutor, seleccionId: number): Promise<{ propiedadId: number; codigo: string; reaccion: Reaccion }[]> {
  const r = await filas<Record<string, unknown>>(ex, 'SELECT e.propiedad_id, p.codigo, e.reaccion FROM propiedades_enviadas e JOIN propiedades p ON p.id = e.propiedad_id WHERE e.seleccion_id = ? ORDER BY e.id', [
    seleccionId,
  ]);
  return r.map((x) => ({ propiedadId: Number(x.propiedad_id), codigo: String(x.codigo), reaccion: x.reaccion as Reaccion }));
}

/** Primera apertura (y cuenta las siguientes). Devuelve true si es la primera. */
export async function registrarVista(ex: Ejecutor, seleccionId: number): Promise<boolean> {
  const r = await ejecutar(ex, 'UPDATE selecciones SET vistas = vistas + 1, vista_en = COALESCE(vista_en, CURRENT_TIMESTAMP(3)) WHERE id = ?', [seleccionId]);
  const primera = await fila<{ v: number }>(ex, 'SELECT vistas AS v FROM selecciones WHERE id = ?', [seleccionId]);
  await ejecutar(ex, 'UPDATE propiedades_enviadas SET vista_en = COALESCE(vista_en, CURRENT_TIMESTAMP(3)) WHERE seleccion_id = ?', [seleccionId]);
  return r.affectedRows === 1 && Number(primera?.v) === 1;
}

export async function reaccionar(ex: Ejecutor, seleccionId: number, propiedadId: number, reaccion: Reaccion): Promise<Reaccion | null> {
  const antes = await fila<{ reaccion: Reaccion }>(ex, 'SELECT reaccion FROM propiedades_enviadas WHERE seleccion_id = ? AND propiedad_id = ? FOR UPDATE', [seleccionId, propiedadId]);
  if (!antes) return null;
  await ejecutar(ex, 'UPDATE propiedades_enviadas SET reaccion = ?, reaccion_en = CURRENT_TIMESTAMP(3), vista_en = COALESCE(vista_en, CURRENT_TIMESTAMP(3)) WHERE seleccion_id = ? AND propiedad_id = ?', [
    reaccion,
    seleccionId,
    propiedadId,
  ]);
  return antes.reaccion;
}
