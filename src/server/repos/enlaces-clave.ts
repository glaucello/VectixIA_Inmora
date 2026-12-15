import 'server-only';
import { ejecutar, fila, type Ejecutor } from './tipos';

// Enlaces de recuperación de contraseña del equipo (migración 017). Solo se guarda el hash.

export async function crear(ex: Ejecutor, d: { usuarioId: number; tokenHash: string; minutos: number; ip: string | null }): Promise<void> {
  // Uno nuevo invalida los anteriores: vale solo el último correo.
  await ejecutar(ex, 'UPDATE enlaces_clave_usuario SET usado_en = UTC_TIMESTAMP(3) WHERE usuario_id = ? AND usado_en IS NULL', [d.usuarioId]);
  await ejecutar(ex, 'INSERT INTO enlaces_clave_usuario (usuario_id, token_hash, expira_en, ip) VALUES (?, ?, UTC_TIMESTAMP(3) + INTERVAL ? MINUTE, ?)', [
    d.usuarioId,
    d.tokenHash,
    d.minutos,
    d.ip,
  ]);
}

/** Segundos desde el último enlace pedido (para no mandar correos en ráfaga). */
export async function segundosDesdeUltimo(ex: Ejecutor, usuarioId: number): Promise<number | null> {
  const f = await fila<{ s: number | null }>(ex, 'SELECT TIMESTAMPDIFF(SECOND, MAX(creado_en), UTC_TIMESTAMP(3)) AS s FROM enlaces_clave_usuario WHERE usuario_id = ?', [usuarioId]);
  return f?.s === null || f?.s === undefined ? null : Number(f.s);
}

/** Consume un enlace válido (sin usar y sin vencer). Devuelve el usuario, o null si no sirve. */
export async function consumir(ex: Ejecutor, tokenHash: string): Promise<number | null> {
  const f = await fila<{ id: number; usuario_id: number }>(
    ex,
    'SELECT id, usuario_id FROM enlaces_clave_usuario WHERE token_hash = ? AND usado_en IS NULL AND expira_en > UTC_TIMESTAMP(3) FOR UPDATE',
    [tokenHash],
  );
  if (!f) return null;
  await ejecutar(ex, 'UPDATE enlaces_clave_usuario SET usado_en = UTC_TIMESTAMP(3) WHERE id = ?', [f.id]);
  return Number(f.usuario_id);
}
