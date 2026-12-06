// Valores al azar y hashes para refresh tokens y códigos de recuperación.
import { createHmac, randomBytes } from 'node:crypto';

export function nuevoTokenOpaco(): string {
  return randomBytes(32).toString('base64url');
}

/** HMAC-SHA256: lo que se guarda en MySQL en lugar del token o código. */
export function hashToken(token: string, secreto: string): string {
  return createHmac('sha256', secreto).update(token).digest('hex');
}

const ALFABETO_CODIGOS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 símbolos, sin 0/O ni 1/I

/** Códigos de recuperación: 10 caracteres (50 bits), agrupados como XXXXX-XXXXX. */
export function nuevoCodigoRecuperacion(): string {
  let s = '';
  for (const x of randomBytes(10)) s += ALFABETO_CODIGOS[x & 31];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

export function normalizarCodigoRecuperacion(c: string): string {
  const s = c.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 10 ? `${s.slice(0, 5)}-${s.slice(5)}` : s;
}
