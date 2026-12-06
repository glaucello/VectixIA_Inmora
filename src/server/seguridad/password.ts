import 'server-only';
import { hash, verify } from '@node-rs/argon2';

// argon2id (Algorithm.Argon2id = 2) con parámetros de OWASP: 19 MiB, 2 iteraciones.
const OPCIONES = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const MIN_LARGO_CLAVE = 12;

export function hashearClave(clave: string): Promise<string> {
  return hash(clave, OPCIONES);
}

export async function verificarClave(hashGuardado: string, clave: string): Promise<boolean> {
  try {
    return await verify(hashGuardado, clave);
  } catch {
    return false;
  }
}

// Hash de una clave al azar: se verifica contra él cuando el correo no existe,
// para que la respuesta tarde lo mismo y no revele qué correos están registrados.
let hashSenuelo: Promise<string> | null = null;
export function obtenerHashSenuelo(): Promise<string> {
  hashSenuelo ??= hashearClave(`senuelo-${Math.random()}-${Date.now()}`);
  return hashSenuelo;
}
