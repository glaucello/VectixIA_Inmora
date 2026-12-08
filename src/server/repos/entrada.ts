import 'server-only';
import { ALCANCES_TOKEN, type AlcanceToken } from '@/dominio/crm';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// API de entrada (n8n, Zernio): tokens por integración, límite por minuto e idempotencia (008/007).

export { ALCANCES_TOKEN, type AlcanceToken };

export interface TokenFila {
  id: number;
  nombre: string;
  prefijo: string;
  alcances: string;
  vence_en: Date | null;
  ultimo_uso: Date | null;
  creado_en: Date;
  creado_por_nombre: string | null;
  revocado_en: Date | null;
}

const SELECT_TOKEN = `SELECT t.id, t.nombre, t.prefijo, t.alcances, t.vence_en, t.ultimo_uso, t.creado_en, t.revocado_en,
  (SELECT u.nombre FROM usuarios u WHERE u.id = t.creado_por) AS creado_por_nombre
  FROM tokens_api t`;
const numT = (t: TokenFila): TokenFila => ({ ...t, id: Number(t.id) });

export async function listarTokens(ex: Ejecutor): Promise<TokenFila[]> {
  return (await filas<TokenFila>(ex, `${SELECT_TOKEN} WHERE t.tipo = 'api' ORDER BY t.revocado_en IS NOT NULL, t.creado_en DESC LIMIT 100`)).map(numT);
}

export async function tokenPorId(ex: Ejecutor, id: number): Promise<TokenFila | null> {
  const r = await fila<TokenFila>(ex, `${SELECT_TOKEN} WHERE t.id = ? AND t.tipo = 'api'`, [id]);
  return r && numT(r);
}

/** Por el hash (índice único): quien prueba no controla el SHA-256 de lo que manda. */
export async function tokenPorHash(ex: Ejecutor, hash: Buffer): Promise<TokenFila | null> {
  const r = await fila<TokenFila>(ex, `${SELECT_TOKEN} WHERE t.hash = ? AND t.tipo = 'api'`, [hash]);
  return r && numT(r);
}

export async function crearToken(ex: Ejecutor, d: { nombre: string; prefijo: string; hash: Buffer; alcances: AlcanceToken[]; venceEn: Date | null; creadoPor: number }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO tokens_api (nombre, prefijo, hash, alcances, vence_en, creado_por) VALUES (?, ?, ?, ?, ?, ?)', [
    d.nombre,
    d.prefijo,
    d.hash,
    d.alcances.join(','),
    d.venceEn,
    d.creadoPor,
  ]);
  return Number(r.insertId);
}

export async function revocarToken(ex: Ejecutor, id: number, usuarioId: number): Promise<boolean> {
  const r = await ejecutar(ex, "UPDATE tokens_api SET revocado_en = UTC_TIMESTAMP(3), revocado_por = ? WHERE id = ? AND tipo = 'api' AND revocado_en IS NULL", [usuarioId, id]);
  return r.affectedRows > 0;
}

export async function marcarUso(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE tokens_api SET ultimo_uso = UTC_TIMESTAMP(3) WHERE id = ?', [id]);
}

/** Suma un pedido al minuto actual y devuelve cuántos lleva el token en ese minuto. */
export async function contarPedido(ex: Ejecutor, tokenId: number): Promise<number> {
  const minuto = "DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:00')";
  await ejecutar(ex, `INSERT INTO tokens_api_uso (token_id, minuto, pedidos) VALUES (?, ${minuto}, 1) ON DUPLICATE KEY UPDATE pedidos = pedidos + 1`, [tokenId]);
  const r = await fila<{ pedidos: number }>(ex, `SELECT pedidos FROM tokens_api_uso WHERE token_id = ? AND minuto = ${minuto}`, [tokenId]);
  await ejecutar(ex, 'DELETE FROM tokens_api_uso WHERE token_id = ? AND minuto < UTC_TIMESTAMP() - INTERVAL 10 MINUTE', [tokenId]);
  return Number(r?.pedidos ?? 0);
}

export async function respuestaGuardada(ex: Ejecutor, tokenId: number, clave: string): Promise<{ estado: number; respuesta: unknown } | null> {
  const r = await fila<{ estado: number; respuesta: unknown }>(
    ex,
    'SELECT estado, respuesta FROM entrada_idempotencia WHERE token_id = ? AND clave = ? AND creado_en > UTC_TIMESTAMP(3) - INTERVAL 24 HOUR',
    [tokenId, clave],
  );
  if (!r) return null;
  return { estado: Number(r.estado), respuesta: typeof r.respuesta === 'string' ? JSON.parse(r.respuesta) : r.respuesta };
}

/** Guarda la respuesta. Si otro pedido con la misma clave llegó antes, MySQL responde ER_DUP_ENTRY. */
export async function guardarRespuesta(ex: Ejecutor, tokenId: number, clave: string, estado: number, respuesta: unknown): Promise<void> {
  await ejecutar(ex, 'DELETE FROM entrada_idempotencia WHERE token_id = ? AND clave = ? AND creado_en <= UTC_TIMESTAMP(3) - INTERVAL 24 HOUR', [tokenId, clave]);
  await ejecutar(ex, 'INSERT INTO entrada_idempotencia (token_id, clave, estado, respuesta) VALUES (?, ?, ?, ?)', [tokenId, clave, estado, JSON.stringify(respuesta)]);
}

export async function limpiarIdempotencia(ex: Ejecutor): Promise<void> {
  await ejecutar(ex, 'DELETE FROM entrada_idempotencia WHERE creado_en < UTC_TIMESTAMP(3) - INTERVAL 24 HOUR LIMIT 1000');
}
