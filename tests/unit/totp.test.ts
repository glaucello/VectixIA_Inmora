import { describe, expect, it } from 'vitest';
import {
  base32Codificar,
  base32Decodificar,
  codigoParaPaso,
  generarSecreto,
  pasoActual,
  uriOtpauth,
  verificarCodigo,
} from '@/server/seguridad/totp';

// Vectores oficiales del RFC 6238, apéndice B (SHA-1, secreto ASCII "12345678901234567890").
// El RFC usa 8 dígitos; con 6 dígitos son los últimos 6 del mismo número.
const SECRETO_RFC = Buffer.from('12345678901234567890', 'ascii');
const VECTORES: [number, string][] = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
];

describe('TOTP (RFC 6238)', () => {
  it.each(VECTORES)('t=%i da %s', (t, esperado) => {
    expect(codigoParaPaso(SECRETO_RFC, Math.floor(t / 30), 8)).toBe(esperado);
    expect(codigoParaPaso(SECRETO_RFC, Math.floor(t / 30), 6)).toBe(esperado.slice(-6));
  });

  it('base32 ida y vuelta (RFC 4648)', () => {
    expect(base32Codificar(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(base32Decodificar('MZXW6YTBOI').toString()).toBe('foobar');
    expect(base32Decodificar('mzxw 6ytb oi====').toString()).toBe('foobar');
    const s = generarSecreto();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decodificar(s)).toHaveLength(20);
  });

  it('acepta el código actual y ±1 paso, y rechaza los demás', () => {
    const secreto = generarSecreto();
    const ahora = Date.UTC(2026, 10, 13, 12, 0, 10);
    const paso = pasoActual(ahora);
    const bytes = base32Decodificar(secreto);
    expect(verificarCodigo(secreto, codigoParaPaso(bytes, paso), ahora)).toBe(paso);
    expect(verificarCodigo(secreto, codigoParaPaso(bytes, paso - 1), ahora)).toBe(paso - 1);
    expect(verificarCodigo(secreto, codigoParaPaso(bytes, paso + 1), ahora)).toBe(paso + 1);
    expect(verificarCodigo(secreto, codigoParaPaso(bytes, paso - 3), ahora)).toBeNull();
  });

  it('rechaza formatos inválidos', () => {
    const s = generarSecreto();
    for (const c of ['', '12345', '1234567', 'abcdef', '12 456', '١٢٣٤٥٦']) expect(verificarCodigo(s, c)).toBeNull();
  });

  it('arma la URI otpauth con emisor y cuenta', () => {
    const u = uriOtpauth('MZXW6YTBOI', 'ana@ejemplo.com');
    expect(u).toMatch(/^otpauth:\/\/totp\/VectixIA%20Inmora%3Aana%40ejemplo\.com\?/);
    expect(u).toContain('secret=MZXW6YTBOI');
    expect(u).toContain('issuer=VectixIA+Inmora');
  });
});
