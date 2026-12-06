// TOTP según RFC 6238 (SHA-1, 6 dígitos, pasos de 30 s), compatible con
// Google Authenticator, Microsoft Authenticator, 1Password, etc.
// Módulo puro (sin base ni red) para poder probarlo con los vectores del RFC.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const PASO_SEGUNDOS = 30;
export const DIGITOS = 6;

export function base32Codificar(buf: Uint8Array): string {
  let bits = 0;
  let valor = 0;
  let salida = '';
  for (const byte of buf) {
    valor = ((valor << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      salida += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) salida += ALFABETO[(valor << (5 - bits)) & 31];
  return salida;
}

export function base32Decodificar(texto: string): Buffer {
  const limpio = texto.replace(/[\s=-]/g, '').toUpperCase();
  let bits = 0;
  let valor = 0;
  const salida: number[] = [];
  for (const c of limpio) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) throw new Error('Secreto base32 inválido');
    valor = ((valor << 5) | i) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      salida.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(salida);
}

/** Secreto nuevo de 20 bytes (160 bits, lo que recomienda el RFC 4226), en base32. */
export function generarSecreto(): string {
  return base32Codificar(randomBytes(20));
}

export function pasoActual(ahoraMs = Date.now()): number {
  return Math.floor(ahoraMs / 1000 / PASO_SEGUNDOS);
}

export function codigoParaPaso(secreto: Buffer, paso: number, digitos = DIGITOS, algoritmo = 'sha1'): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const hmac = createHmac(algoritmo, secreto).update(contador).digest();
  const desplazamiento = hmac[hmac.length - 1]! & 0x0f;
  const binario =
    ((hmac[desplazamiento]! & 0x7f) << 24) |
    (hmac[desplazamiento + 1]! << 16) |
    (hmac[desplazamiento + 2]! << 8) |
    hmac[desplazamiento + 3]!;
  return String(binario % 10 ** digitos).padStart(digitos, '0');
}

/**
 * Verifica un código con tolerancia de ±1 paso (reloj del teléfono desfasado).
 * Devuelve el paso que coincidió, o null. El llamador debe rechazar pasos <= al último usado.
 */
export function verificarCodigo(secretoBase32: string, codigo: string, ahoraMs = Date.now(), ventana = 1): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  const secreto = base32Decodificar(secretoBase32);
  const actual = pasoActual(ahoraMs);
  let encontrado: number | null = null;
  for (let d = -ventana; d <= ventana; d++) {
    const esperado = Buffer.from(codigoParaPaso(secreto, actual + d));
    // Se recorren todos los pasos para no filtrar información por tiempo.
    if (timingSafeEqual(esperado, Buffer.from(codigo)) && encontrado === null) encontrado = actual + d;
  }
  return encontrado;
}

export function uriOtpauth(secretoBase32: string, cuenta: string, emisor = 'VectixIA Inmora'): string {
  const etiqueta = encodeURIComponent(`${emisor}:${cuenta}`);
  const p = new URLSearchParams({
    secret: secretoBase32,
    issuer: emisor,
    algorithm: 'SHA1',
    digits: String(DIGITOS),
    period: String(PASO_SEGUNDOS),
  });
  return `otpauth://totp/${etiqueta}?${p.toString()}`;
}
