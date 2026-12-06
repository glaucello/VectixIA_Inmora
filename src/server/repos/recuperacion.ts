import 'server-only';
import { ejecutar, filas, type Ejecutor } from './tipos';

/** Borra los códigos anteriores del usuario y guarda los nuevos (solo sus hashes). */
export async function reemplazarCodigos(ex: Ejecutor, usuarioId: number, hashes: string[]): Promise<void> {
  // Se borra por clave primaria: un DELETE por usuario_id sin filas toma un bloqueo de rango que
  // choca con el alta simultánea de otro usuario (deadlock).
  const previos = await filas<{ id: number }>(ex, 'SELECT id FROM codigos_recuperacion WHERE usuario_id = ?', [usuarioId]);
  for (const p of previos) await ejecutar(ex, 'DELETE FROM codigos_recuperacion WHERE id = ?', [p.id]);
  for (const h of hashes) {
    await ejecutar(ex, 'INSERT INTO codigos_recuperacion (usuario_id, codigo_hash) VALUES (?, ?)', [usuarioId, h]);
  }
}

/** Marca un código como usado. Devuelve false si no existe o ya se había usado (cada código sirve una sola vez). */
export async function usarCodigo(ex: Ejecutor, usuarioId: number, hash: string): Promise<boolean> {
  const r = await ejecutar(
    ex,
    'UPDATE codigos_recuperacion SET usado_en = UTC_TIMESTAMP(3) WHERE usuario_id = ? AND codigo_hash = ? AND usado_en IS NULL',
    [usuarioId, hash],
  );
  return r.affectedRows === 1;
}
