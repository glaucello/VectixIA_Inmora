import 'server-only';
import { ejecutar, fila, type Ejecutor } from './tipos';

export async function crearSesion(
  ex: Ejecutor,
  d: { usuarioId: number; expiraEn: Date; ip: string | null; agente: string | null },
): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO sesiones (usuario_id, expira_en, ip, agente) VALUES (?, ?, ?, ?)', [
    d.usuarioId,
    d.expiraEn,
    d.ip,
    d.agente ? d.agente.slice(0, 255) : null,
  ]);
  return Number(r.insertId);
}

export async function crearRefresh(ex: Ejecutor, sesionId: number, tokenHash: string, expiraEn: Date): Promise<void> {
  await ejecutar(ex, 'INSERT INTO refresh_tokens (sesion_id, token_hash, expira_en) VALUES (?, ?, ?)', [
    sesionId,
    tokenHash,
    expiraEn,
  ]);
}

export interface RefreshConSesion {
  refresh_id: number;
  sesion_id: number;
  usuario_id: number;
  usuario_activo: number;
  refresh_expira: Date;
  usado_en: Date | null;
  sesion_expira: Date;
  revocada_en: Date | null;
}

/** Busca el refresh y bloquea su fila (dentro de una transacción) para que dos pedidos simultáneos no lo roten dos veces. */
export async function buscarRefreshParaRotar(ex: Ejecutor, tokenHash: string): Promise<RefreshConSesion | null> {
  const r = await fila<RefreshConSesion>(
    ex,
    `SELECT rt.id AS refresh_id, rt.sesion_id, s.usuario_id, u.activo AS usuario_activo,
            rt.expira_en AS refresh_expira, rt.usado_en, s.expira_en AS sesion_expira, s.revocada_en
       FROM refresh_tokens rt
       JOIN sesiones s ON s.id = rt.sesion_id
       JOIN usuarios u ON u.id = s.usuario_id
      WHERE rt.token_hash = ?
      FOR UPDATE`,
    [tokenHash],
  );
  return r && { ...r, refresh_id: Number(r.refresh_id), sesion_id: Number(r.sesion_id), usuario_id: Number(r.usuario_id) };
}

export async function marcarRefreshUsado(ex: Ejecutor, refreshId: number): Promise<void> {
  await ejecutar(ex, 'UPDATE refresh_tokens SET usado_en = UTC_TIMESTAMP(3) WHERE id = ?', [refreshId]);
}

export async function tocarSesion(ex: Ejecutor, sesionId: number): Promise<void> {
  await ejecutar(ex, 'UPDATE sesiones SET ultimo_uso = UTC_TIMESTAMP(3) WHERE id = ?', [sesionId]);
}

export async function revocarSesion(ex: Ejecutor, sesionId: number, motivo: string): Promise<void> {
  await ejecutar(
    ex,
    'UPDATE sesiones SET revocada_en = UTC_TIMESTAMP(3), motivo_revocacion = ? WHERE id = ? AND revocada_en IS NULL',
    [motivo, sesionId],
  );
}

export async function revocarSesionesDeUsuario(ex: Ejecutor, usuarioId: number, motivo: string): Promise<void> {
  await ejecutar(
    ex,
    'UPDATE sesiones SET revocada_en = UTC_TIMESTAMP(3), motivo_revocacion = ? WHERE usuario_id = ? AND revocada_en IS NULL',
    [motivo, usuarioId],
  );
}

export interface SesionVigente {
  usuario_id: number;
  email: string;
  nombre: string;
  es_soporte: number;
}

/** Sesión no revocada ni vencida, de un usuario activo. Se consulta en cada pedido autenticado. */
export async function buscarSesionVigente(ex: Ejecutor, sesionId: number, usuarioId: number): Promise<SesionVigente | null> {
  const r = await fila<SesionVigente>(
    ex,
    `SELECT u.id AS usuario_id, u.email, u.nombre, u.es_soporte
       FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.id = ? AND s.usuario_id = ? AND s.revocada_en IS NULL
        AND s.expira_en > UTC_TIMESTAMP(3) AND u.activo = 1 AND u.mfa_activo = 1`,
    [sesionId, usuarioId],
  );
  return r && { ...r, usuario_id: Number(r.usuario_id) };
}
