// AES-256-GCM para guardar los secretos TOTP cifrados en MySQL.
// Formato: versión (1 byte) | iv (12) | tag (16) | texto cifrado.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 1;

export function cifrar(texto: string, claveBase64: string): Buffer {
  const clave = Buffer.from(claveBase64, 'base64');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave, iv);
  const cuerpo = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, c.getAuthTag(), cuerpo]);
}

export function descifrar(datos: Buffer, claveBase64: string): string {
  if (datos[0] !== VERSION) throw new Error('Formato de cifrado desconocido');
  const clave = Buffer.from(claveBase64, 'base64');
  const iv = datos.subarray(1, 13);
  const tag = datos.subarray(13, 29);
  const d = createDecipheriv('aes-256-gcm', clave, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(datos.subarray(29)), d.final()]).toString('utf8');
}
