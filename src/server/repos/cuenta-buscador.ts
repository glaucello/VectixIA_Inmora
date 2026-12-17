import 'server-only';
import type { Frecuencia } from '@/dominio/cuenta-buscador';
import type { FiltrosPortal } from '@/dominio/portal-busqueda';
import { sqlBusqueda } from './portal-busqueda';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// Cuenta del buscador: favoritos, alertas (busquedas_guardadas) y búsquedas sin resultado.
// Cada consulta de favoritos y alertas va atada a la cuenta: nadie toca lo de otro.

const ISO = (c: string) => `DATE_FORMAT(${c}, '%Y-%m-%dT%H:%i:%s.%fZ')`;
const json = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;

// ── Favoritos ────────────────────────────────────────────────────────────────

export async function idsFavoritos(ex: Ejecutor, cuentaId: number): Promise<number[]> {
  return (await filas<{ propiedad_id: number }>(ex, 'SELECT propiedad_id FROM favoritos WHERE cuenta_id = ? ORDER BY creado_en DESC', [cuentaId])).map((x) => Number(x.propiedad_id));
}

export async function contarFavoritos(ex: Ejecutor, cuentaId: number): Promise<number> {
  return Number((await fila<{ n: number }>(ex, 'SELECT COUNT(*) AS n FROM favoritos WHERE cuenta_id = ?', [cuentaId]))?.n ?? 0);
}

export interface FilaFavorito {
  propiedadId: number;
  codigo: string;
  titulo: string | null;
  tipo: string;
  ruta: string;
  ambientes: number | null;
  nota: string | null;
  guardadoEn: string;
}

export async function favoritos(ex: Ejecutor, cuentaId: number): Promise<FilaFavorito[]> {
  const r = await filas<{ propiedad_id: number; codigo: string; titulo: string | null; tipo: string; ruta: string; ambientes: number | null; nota: string | null; creado: string }>(
    ex,
    `SELECT f.propiedad_id, p.codigo, p.titulo, t.nombre AS tipo, u.ruta, p.ambientes, f.nota, ${ISO('f.creado_en')} AS creado
       FROM favoritos f JOIN propiedades p ON p.id = f.propiedad_id JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id JOIN ubicaciones u ON u.id = p.ubicacion_id
      WHERE f.cuenta_id = ? ORDER BY f.creado_en DESC`,
    [cuentaId],
  );
  return r.map((x) => ({ propiedadId: Number(x.propiedad_id), codigo: x.codigo, titulo: x.titulo, tipo: x.tipo, ruta: x.ruta, ambientes: x.ambientes, nota: x.nota, guardadoEn: x.creado }));
}

/** true si se agregó ahora (false si ya estaba). */
export async function agregarFavorito(ex: Ejecutor, cuentaId: number, propiedadId: number): Promise<boolean> {
  return (await ejecutar(ex, 'INSERT IGNORE INTO favoritos (cuenta_id, propiedad_id) VALUES (?, ?)', [cuentaId, propiedadId])).affectedRows > 0;
}

export async function notaFavorito(ex: Ejecutor, cuentaId: number, propiedadId: number, nota: string | null): Promise<boolean> {
  return (await ejecutar(ex, 'UPDATE favoritos SET nota = ? WHERE cuenta_id = ? AND propiedad_id = ?', [nota, cuentaId, propiedadId])).affectedRows > 0;
}

export async function quitarFavorito(ex: Ejecutor, cuentaId: number, propiedadId: number): Promise<boolean> {
  return (await ejecutar(ex, 'DELETE FROM favoritos WHERE cuenta_id = ? AND propiedad_id = ?', [cuentaId, propiedadId])).affectedRows > 0;
}

// ── Alertas (búsquedas guardadas) ────────────────────────────────────────────

export interface FilaAlerta {
  id: number;
  nombre: string;
  criterios: FiltrosPortal;
  frecuencia: Frecuencia;
  activa: boolean;
  creadaEn: string;
  ultimoEnvio: string | null;
}

const COLS_ALERTA = `id, nombre, criterios, frecuencia, activa, ${ISO('creado_en')} AS creada, IF(ultimo_envio IS NULL, NULL, ${ISO('ultimo_envio')}) AS envio`;
type FilaAlertaSql = { id: number; nombre: string | null; criterios: unknown; frecuencia: Frecuencia; activa: number; creada: string; envio: string | null };
const aAlerta = (x: FilaAlertaSql): FilaAlerta => ({
  id: Number(x.id),
  nombre: x.nombre ?? '',
  criterios: json<FiltrosPortal>(x.criterios),
  frecuencia: x.frecuencia,
  activa: x.activa === 1,
  creadaEn: x.creada,
  ultimoEnvio: x.envio,
});

export async function alertas(ex: Ejecutor, cuentaId: number): Promise<FilaAlerta[]> {
  return (await filas<FilaAlertaSql>(ex, `SELECT ${COLS_ALERTA} FROM busquedas_guardadas WHERE cuenta_id = ? ORDER BY creado_en DESC`, [cuentaId])).map(aAlerta);
}

export async function contarAlertas(ex: Ejecutor, cuentaId: number): Promise<number> {
  return Number((await fila<{ n: number }>(ex, 'SELECT COUNT(*) AS n FROM busquedas_guardadas WHERE cuenta_id = ?', [cuentaId]))?.n ?? 0);
}

/** Id de una alerta de la cuenta con exactamente esos criterios, si existe. */
export async function alertaIgual(ex: Ejecutor, cuentaId: number, criterios: FiltrosPortal): Promise<number | null> {
  const r = await fila<{ id: number }>(ex, 'SELECT id FROM busquedas_guardadas WHERE cuenta_id = ? AND criterios = CAST(? AS JSON) LIMIT 1', [cuentaId, JSON.stringify(criterios)]);
  return r ? Number(r.id) : null;
}

/**
 * Crea la alerta y anota como "ya vistas" las propiedades que hoy cumplen los criterios: el correo
 * avisa solo lo que se publique después.
 */
export async function crearAlerta(ex: Ejecutor, d: { cuentaId: number; nombre: string; criterios: FiltrosPortal; frecuencia: Frecuencia }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO busquedas_guardadas (cuenta_id, nombre, criterios, frecuencia, revisada_en) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP(3))', [
    d.cuentaId,
    d.nombre,
    JSON.stringify(d.criterios),
    d.frecuencia,
  ]);
  const id = r.insertId;
  const s = sqlBusqueda(d.criterios);
  await ejecutar(
    ex,
    `INSERT IGNORE INTO coincidencias (propiedad_id, busqueda_guardada_id, disparador, puntaje, detalle, estado)
     SELECT p.id, ?, 'nueva_busqueda', 100, JSON_ARRAY(), 'notificada' ${s.desde} WHERE ${s.where}`,
    [id, ...s.params],
  );
  return id;
}

export async function cambiarAlerta(ex: Ejecutor, cuentaId: number, id: number, d: { nombre?: string; frecuencia?: Frecuencia; activa?: boolean }): Promise<boolean> {
  const sets: string[] = [];
  const params: unknown[] = [];
  const a = await fila<{ criterios: unknown; activa: number }>(ex, 'SELECT criterios, activa FROM busquedas_guardadas WHERE id = ? AND cuenta_id = ? FOR UPDATE', [id, cuentaId]);
  if (!a) return false;
  if (d.nombre !== undefined) {
    sets.push('nombre = ?');
    params.push(d.nombre);
  }
  if (d.frecuencia !== undefined) {
    sets.push('frecuencia = ?');
    params.push(d.frecuencia);
  }
  if (d.activa !== undefined) {
    sets.push('activa = ?');
    params.push(d.activa ? 1 : 0);
    // Al reactivarla, lo publicado mientras estuvo pausada queda como visto: no llega todo de golpe.
    if (d.activa && a.activa === 0) {
      sets.push('revisada_en = CURRENT_TIMESTAMP(3)');
      await marcarVistas(ex, id, json<FiltrosPortal>(a.criterios));
    }
  }
  if (sets.length) await ejecutar(ex, `UPDATE busquedas_guardadas SET ${sets.join(', ')} WHERE id = ? AND cuenta_id = ?`, [...params, id, cuentaId]);
  return true;
}

async function marcarVistas(ex: Ejecutor, id: number, criterios: FiltrosPortal): Promise<void> {
  const s = sqlBusqueda(criterios);
  await ejecutar(
    ex,
    `INSERT IGNORE INTO coincidencias (propiedad_id, busqueda_guardada_id, disparador, puntaje, detalle, estado)
     SELECT p.id, ?, 'recalculo', 100, JSON_ARRAY(), 'notificada' ${s.desde} WHERE ${s.where}`,
    [id, ...s.params],
  );
}

export async function borrarAlerta(ex: Ejecutor, cuentaId: number, id: number): Promise<boolean> {
  const a = await fila(ex, 'SELECT id FROM busquedas_guardadas WHERE id = ? AND cuenta_id = ? FOR UPDATE', [id, cuentaId]);
  if (!a) return false;
  await ejecutar(ex, 'DELETE FROM coincidencias WHERE busqueda_guardada_id = ?', [id]);
  await ejecutar(ex, 'DELETE FROM busquedas_guardadas WHERE id = ?', [id]);
  return true;
}

/** Alerta por id, sin cuenta (enlace firmado del correo para pausarla). */
export async function alertaPorId(ex: Ejecutor, id: number): Promise<{ id: number; nombre: string; activa: boolean } | null> {
  const r = await fila<{ id: number; nombre: string | null; activa: number }>(ex, 'SELECT id, nombre, activa FROM busquedas_guardadas WHERE id = ?', [id]);
  return r && { id: Number(r.id), nombre: r.nombre ?? '', activa: r.activa === 1 };
}

export async function pausarAlerta(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE busquedas_guardadas SET activa = 0 WHERE id = ?', [id]);
}

export interface AlertaParaRevisar {
  id: number;
  cuentaId: number;
  personaId: number;
  email: string;
  nombrePersona: string;
  nombre: string;
  criterios: FiltrosPortal;
}

/**
 * Alertas que toca revisar ahora (ver limitesRevision en el dominio). Solo de cuentas activas, con el
 * correo confirmado y sin baja pedida. Bloquea las filas: dos workers no mandan el mismo correo.
 */
export async function paraRevisar(
  ex: Ejecutor,
  l: { conHorario: boolean; inicioHoy: Date; inicioSemana: Date; ultimaInmediata: Date },
  limite: number,
): Promise<AlertaParaRevisar[]> {
  const cond = ["(b.frecuencia = 'inmediata' AND (b.revisada_en IS NULL OR b.revisada_en < ?))"];
  const params: unknown[] = [l.ultimaInmediata];
  if (l.conHorario) {
    cond.push("(b.frecuencia = 'diaria' AND (b.revisada_en IS NULL OR b.revisada_en < ?))", "(b.frecuencia = 'semanal' AND (b.revisada_en IS NULL OR b.revisada_en < ?))");
    params.push(l.inicioHoy, l.inicioSemana);
  }
  const r = await filas<{ id: number; cuenta_id: number; persona_id: number; email: string; nombre_persona: string; nombre: string | null; criterios: unknown }>(
    ex,
    `SELECT b.id, b.cuenta_id, c.persona_id, c.email, pe.nombre AS nombre_persona, b.nombre, b.criterios
       FROM busquedas_guardadas b JOIN cuentas_portal c ON c.id = b.cuenta_id JOIN personas pe ON pe.id = c.persona_id
      WHERE b.activa = 1 AND c.activa = 1 AND c.eliminado_en IS NULL AND c.email_verificado_en IS NOT NULL AND (${cond.join(' OR ')})
      ORDER BY b.revisada_en IS NOT NULL, b.revisada_en, b.id LIMIT ${Math.max(1, Math.min(500, limite))} FOR UPDATE OF b SKIP LOCKED`,
    params,
  );
  return r.map((x) => ({
    id: Number(x.id),
    cuentaId: Number(x.cuenta_id),
    personaId: Number(x.persona_id),
    email: x.email,
    nombrePersona: x.nombre_persona,
    nombre: x.nombre ?? '',
    criterios: json<FiltrosPortal>(x.criterios),
  }));
}

/** Publicadas que cumplen y todavía no se avisaron por esta alerta, de la más nueva a la más vieja. */
export async function novedades(ex: Ejecutor, alertaId: number, criterios: FiltrosPortal, limite = 50): Promise<number[]> {
  const s = sqlBusqueda(criterios);
  const r = await filas<{ id: number }>(
    ex,
    `SELECT p.id ${s.desde} WHERE ${s.where}
        AND NOT EXISTS (SELECT 1 FROM coincidencias c WHERE c.propiedad_id = p.id AND c.busqueda_guardada_id = ?)
      ORDER BY COALESCE(p.publicada_en, p.creado_en) DESC, p.id DESC LIMIT ${Math.max(1, Math.min(500, limite))}`,
    [...s.params, alertaId],
  );
  return r.map((x) => Number(x.id));
}

export async function registrarAvisadas(ex: Ejecutor, alertaId: number, propiedadIds: number[]): Promise<void> {
  if (!propiedadIds.length) return;
  await ejecutar(
    ex,
    `INSERT IGNORE INTO coincidencias (propiedad_id, busqueda_guardada_id, disparador, puntaje, detalle, estado, notificado_persona_en)
     VALUES ${propiedadIds.map(() => "(?, ?, 'publicacion', 100, JSON_ARRAY(), 'notificada', CURRENT_TIMESTAMP(3))").join(', ')}`,
    propiedadIds.flatMap((p) => [p, alertaId]),
  );
}

export async function marcarRevisada(ex: Ejecutor, id: number, enviada: boolean): Promise<void> {
  await ejecutar(ex, `UPDATE busquedas_guardadas SET revisada_en = CURRENT_TIMESTAMP(3)${enviada ? ', ultimo_envio = CURRENT_TIMESTAMP(3)' : ''} WHERE id = ?`, [id]);
}

// ── Búsquedas sin resultado (sin datos personales) ───────────────────────────

/** Registros del visitante desde esa fecha y si ya registró esta búsqueda. */
export async function sinResultadoDelVisitante(ex: Ejecutor, visitante: string, clave: string, desde: Date): Promise<{ total: number; repetida: boolean }> {
  const r = await fila<{ total: number; repetida: number }>(
    ex,
    'SELECT COUNT(*) AS total, COALESCE(SUM(clave = ?), 0) AS repetida FROM busquedas_sin_resultado WHERE visitante = ? AND creado_en >= ?',
    [clave, visitante, desde],
  );
  return { total: Number(r?.total ?? 0), repetida: Number(r?.repetida ?? 0) > 0 };
}

export async function registrarSinResultado(ex: Ejecutor, d: { criterios: FiltrosPortal; clave: string; descripcion: string; visitante: string }): Promise<void> {
  await ejecutar(ex, 'INSERT INTO busquedas_sin_resultado (criterios, clave, descripcion, visitante) VALUES (?, ?, ?, ?)', [JSON.stringify(d.criterios), d.clave, d.descripcion, d.visitante]);
}

export interface DemandaSinOferta {
  descripcion: string;
  criterios: FiltrosPortal;
  veces: number;
  ultima: string;
}

/** Lo que más se buscó sin encontrar nada en los últimos días, agrupado por criterios. */
export async function demandaSinOferta(ex: Ejecutor, dias: number, limite: number): Promise<{ filas: DemandaSinOferta[]; total: number }> {
  const desde = 'creado_en >= UTC_TIMESTAMP(3) - INTERVAL ? DAY';
  const [r, t] = await Promise.all([
    filas<{ descripcion: string; criterios: unknown; veces: number; ultima: string }>(
      ex,
      `SELECT ANY_VALUE(descripcion) AS descripcion, ANY_VALUE(criterios) AS criterios, COUNT(*) AS veces, ${ISO('MAX(creado_en)')} AS ultima
         FROM busquedas_sin_resultado WHERE ${desde} AND clave <> '' GROUP BY clave ORDER BY veces DESC, MAX(creado_en) DESC LIMIT ${Math.max(1, Math.min(100, limite))}`,
      [dias],
    ),
    fila<{ n: number }>(ex, `SELECT COUNT(*) AS n FROM busquedas_sin_resultado WHERE ${desde}`, [dias]),
  ]);
  return { filas: r.map((x) => ({ descripcion: x.descripcion, criterios: json<FiltrosPortal>(x.criterios), veces: Number(x.veces), ultima: x.ultima })), total: Number(t?.n ?? 0) };
}
