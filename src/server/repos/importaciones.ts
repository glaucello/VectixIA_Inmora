import 'server-only';
import type { EstadoFila, EstadoImportacion, Importacion } from '@/dominio/importacion';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

const ISO = (c: string) => `DATE_FORMAT(${c}, '%Y-%m-%dT%H:%i:%s.%fZ')`;
const COLUMNAS = `i.id, i.archivo, i.estado, i.filas_total, i.filas_error, u.nombre AS creado_por, ${ISO('i.creado_en')} AS creado_en, ${ISO('i.terminado_en')} AS terminado_en,
  (SELECT COUNT(*) FROM importacion_filas f WHERE f.importacion_id = i.id AND f.estado = 'ok') AS ok,
  (SELECT COUNT(*) FROM importacion_filas f WHERE f.importacion_id = i.id AND f.estado = 'advertencia') AS advertencias,
  (SELECT COUNT(*) FROM importacion_filas f WHERE f.importacion_id = i.id AND f.estado = 'importada') AS importadas`;

interface Fila {
  id: number;
  archivo: string;
  estado: EstadoImportacion;
  filas_total: number;
  filas_error: number;
  creado_por: string | null;
  creado_en: string;
  terminado_en: string | null;
  ok: number;
  advertencias: number;
  importadas: number;
}
const aImportacion = (x: Fila): Importacion => ({
  id: x.id,
  archivo: x.archivo,
  estado: x.estado,
  total: x.filas_total,
  ok: Number(x.ok),
  errores: x.filas_error,
  advertencias: Number(x.advertencias),
  importadas: Number(x.importadas),
  creadoPor: x.creado_por,
  creadoEn: x.creado_en,
  terminadoEn: x.terminado_en,
});

export async function crear(ex: Ejecutor, d: { archivo: string; creadoPor: number; total: number }): Promise<number> {
  const r = await ejecutar(ex, "INSERT INTO importaciones (tipo, archivo, estado, filas_total, creado_por) VALUES ('propiedades', ?, 'validando', ?, ?)", [d.archivo, d.total, d.creadoPor]);
  return r.insertId;
}

export interface FilaGuardada {
  fila: number;
  datos: unknown;
  estado: EstadoFila;
  errores: { errores: string[]; advertencias: string[] } | null;
}

export async function guardarFilas(ex: Ejecutor, id: number, lista: FilaGuardada[]): Promise<void> {
  for (let i = 0; i < lista.length; i += 200) {
    const lote = lista.slice(i, i + 200);
    await ejecutar(
      ex,
      `INSERT INTO importacion_filas (importacion_id, fila, datos, estado, errores) VALUES ${lote.map(() => '(?, ?, ?, ?, ?)').join(', ')}`,
      lote.flatMap((f) => [id, f.fila, JSON.stringify(f.datos), f.estado, f.errores ? JSON.stringify(f.errores) : null]),
    );
  }
}

export async function fijarEstado(ex: Ejecutor, id: number, estado: EstadoImportacion, conteos?: { ok: number; error: number }): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE importaciones SET estado = ?${conteos ? ', filas_ok = ?, filas_error = ?' : ''}${estado === 'terminada' || estado === 'cancelada' ? ', terminado_en = UTC_TIMESTAMP(3)' : ''} WHERE id = ?`,
    conteos ? [estado, conteos.ok, conteos.error, id] : [estado, id],
  );
}

export async function porId(ex: Ejecutor, id: number, bloquear = false): Promise<Importacion | null> {
  if (bloquear) await ejecutar(ex, 'SELECT id FROM importaciones WHERE id = ? FOR UPDATE', [id]);
  const r = await fila<Fila>(ex, `SELECT ${COLUMNAS} FROM importaciones i LEFT JOIN usuarios u ON u.id = i.creado_por WHERE i.id = ? AND i.tipo = 'propiedades'`, [id]);
  return r && aImportacion(r);
}

export async function listar(ex: Ejecutor, limite = 20): Promise<Importacion[]> {
  const r = await filas<Fila>(ex, `SELECT ${COLUMNAS} FROM importaciones i LEFT JOIN usuarios u ON u.id = i.creado_por WHERE i.tipo = 'propiedades' ORDER BY i.id DESC LIMIT ${limite}`);
  return r.map(aImportacion);
}

export async function filasDe(ex: Ejecutor, id: number): Promise<{ fila: number; datos: unknown; estado: EstadoFila; errores: { errores: string[]; advertencias: string[] } | null; entidad_id: number | null; codigo: string | null }[]> {
  const r = await filas<{ fila: number; datos: unknown; estado: EstadoFila; errores: unknown; entidad_id: number | null; codigo: string | null }>(
    ex,
    'SELECT f.fila, f.datos, f.estado, f.errores, f.entidad_id, p.codigo FROM importacion_filas f LEFT JOIN propiedades p ON p.id = f.entidad_id WHERE f.importacion_id = ? ORDER BY f.fila',
    [id],
  );
  const json = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);
  return r.map((x) => ({ ...x, datos: json(x.datos), errores: (json(x.errores) as { errores: string[]; advertencias: string[] } | null) ?? null }));
}

export async function marcarFila(ex: Ejecutor, id: number, nro: number, estado: EstadoFila, entidadId: number | null, errores?: { errores: string[]; advertencias: string[] }): Promise<void> {
  await ejecutar(ex, `UPDATE importacion_filas SET estado = ?, entidad_id = ?${errores ? ', errores = ?' : ''} WHERE importacion_id = ? AND fila = ?`, [
    estado,
    entidadId,
    ...(errores ? [JSON.stringify(errores)] : []),
    id,
    nro,
  ]);
}

// ── Datos de referencia para validar ─────────────────────────────────────────

/** Ubicaciones candidatas: la ruta exacta o el mismo nombre (sin importar acentos ni mayúsculas). */
export async function candidatasUbicacion(ex: Ejecutor, ruta: string, nombre: string): Promise<{ id: number; tipo: string; nombre: string; ruta: string }[]> {
  return filas(ex, "SELECT id, tipo, nombre, ruta FROM ubicaciones WHERE activa = 1 AND tipo <> 'provincia' AND (ruta = ? OR nombre = ?) LIMIT 50", [ruta, nombre]);
}

export async function agentesConCorreo(ex: Ejecutor): Promise<{ id: number; nombre: string; email: string }[]> {
  return filas(
    ex,
    `SELECT DISTINCT u.id, u.nombre, u.email FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND u.es_soporte = 0 AND rp.permiso_clave IN ('propiedades.crear', 'propiedades.editar')`,
  );
}

/** Direcciones ya cargadas (para avisar duplicados). */
export async function direccionesExistentes(ex: Ejecutor): Promise<{ codigo: string; ubicacion_id: number; calle: string; altura: string | null; piso: string | null; depto: string | null }[]> {
  return filas(ex, "SELECT codigo, ubicacion_id, calle, altura, piso, depto FROM propiedades WHERE calle IS NOT NULL AND eliminado_en IS NULL AND estado <> 'baja'");
}
