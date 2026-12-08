import 'server-only';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

/** Aviso en la campana para cada usuario activo que tiene un permiso. Devuelve a cuántos. */
export async function paraPermiso(ex: Ejecutor, permiso: string, n: { tipo: string; titulo: string; cuerpo?: string; enlace?: string }): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO notificaciones (usuario_id, tipo, titulo, cuerpo, enlace)
     SELECT DISTINCT u.id, ?, ?, ?, ?
       FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND rp.permiso_clave = ?`,
    [n.tipo, n.titulo.slice(0, 160), n.cuerpo?.slice(0, 500) ?? null, n.enlace ?? null, permiso],
  );
  return r.affectedRows;
}

export interface Notificacion {
  id: number;
  tipo: string;
  titulo: string;
  cuerpo: string | null;
  enlace: string | null;
  leida: boolean;
  creadoEn: string;
}

export async function deUsuario(ex: Ejecutor, usuarioId: number, limite = 20): Promise<{ lista: Notificacion[]; sinLeer: number }> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT id, tipo, titulo, cuerpo, enlace, leida_en, creado_en FROM notificaciones WHERE usuario_id = ? ORDER BY id DESC LIMIT ${Math.min(50, Math.max(1, limite))}`,
    [usuarioId],
  );
  const c = await fila<{ n: number }>(ex, 'SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND leida_en IS NULL', [usuarioId]);
  return {
    sinLeer: Number(c?.n ?? 0),
    lista: r.map((x) => ({
      id: Number(x.id),
      tipo: String(x.tipo),
      titulo: String(x.titulo),
      cuerpo: (x.cuerpo as string) ?? null,
      enlace: (x.enlace as string) ?? null,
      leida: x.leida_en !== null,
      creadoEn: (x.creado_en as Date).toISOString(),
    })),
  };
}

/** Marca leídas las indicadas (o todas) solo del propio usuario. */
export async function marcarLeidas(ex: Ejecutor, usuarioId: number, ids: number[] | null): Promise<void> {
  if (ids && !ids.length) return;
  await ejecutar(
    ex,
    `UPDATE notificaciones SET leida_en = UTC_TIMESTAMP(3) WHERE usuario_id = ? AND leida_en IS NULL${ids ? ` AND id IN (${ids.map(() => '?').join(',')})` : ''}`,
    [usuarioId, ...(ids ?? [])],
  );
}
