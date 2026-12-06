import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

// Tokens de la API de entrada (PLAN-V2 2.2): "vxk_" + 32 bytes al azar en base64url (43 caracteres).
// En la base solo queda el SHA-256: con 256 bits de azar no se puede adivinar ni probar por fuerza bruta.
const PREFIJO = 'vxk_';
const FORMATO = /^vxk_[A-Za-z0-9_-]{43}$/;

export function nuevoTokenApi(): { token: string; prefijo: string; hash: Buffer } {
  const token = `${PREFIJO}${randomBytes(32).toString('base64url')}`;
  return { token, prefijo: token.slice(0, 12), hash: hashTokenApi(token) };
}

export function hashTokenApi(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

/** Token del encabezado Authorization: Bearer, solo si tiene el formato esperado. */
export function tokenDeCabecera(autorizacion: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(autorizacion?.trim() ?? '');
  return m && FORMATO.test(m[1]!) ? m[1]! : null;
}
