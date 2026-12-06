import { randomBytes } from 'node:crypto';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { hashToken, normalizarCodigoRecuperacion, nuevoCodigoRecuperacion, nuevoTokenOpaco } from '@/server/seguridad/azar';
import { cifrar, descifrar } from '@/server/seguridad/cifrado';
import { firmarAcceso, firmarMfa, verificarAcceso, verificarMfa } from '@/server/seguridad/tokens';

const SECRETO = 'x'.repeat(48);
const OTRO = 'y'.repeat(48);

describe('cifrado AES-256-GCM del secreto TOTP', () => {
  const clave = randomBytes(32).toString('base64');

  it('cifra y descifra', () => {
    const c = cifrar('MZXW6YTBOI', clave);
    expect(c.toString('utf8')).not.toContain('MZXW6YTBOI');
    expect(descifrar(c, clave)).toBe('MZXW6YTBOI');
  });

  it('dos cifrados del mismo texto son distintos (iv al azar)', () => {
    expect(cifrar('A', clave).equals(cifrar('A', clave))).toBe(false);
  });

  it('falla si el dato fue alterado o la clave es otra', () => {
    const c = cifrar('MZXW6YTBOI', clave);
    c[c.length - 1]! ^= 1;
    expect(() => descifrar(c, clave)).toThrow();
    expect(() => descifrar(cifrar('A', clave), randomBytes(32).toString('base64'))).toThrow();
  });
});

describe('tokens de sesión', () => {
  it('firma y verifica el token de acceso', async () => {
    const t = await firmarAcceso({ usuarioId: 7, sesionId: 3 }, SECRETO);
    expect(await verificarAcceso(t, SECRETO)).toEqual({ usuarioId: 7, sesionId: 3 });
  });

  it('rechaza un token firmado con otro secreto o manipulado', async () => {
    const t = await firmarAcceso({ usuarioId: 7, sesionId: 3 }, SECRETO);
    expect(await verificarAcceso(t, OTRO)).toBeNull();
    const [h, , f] = t.split('.');
    const cuerpo = Buffer.from(JSON.stringify({ sub: '1', sid: 3, rol: 'admin', iss: 'vectixia-inmora', aud: 'acceso', exp: 9999999999 })).toString('base64url');
    expect(await verificarAcceso(`${h}.${cuerpo}.${f}`, SECRETO)).toBeNull();
  });

  it('el token del paso MFA no sirve como token de acceso, ni al revés', async () => {
    const mfa = await firmarMfa(7, SECRETO);
    expect(await verificarAcceso(mfa, SECRETO)).toBeNull();
    expect(await verificarMfa(mfa, SECRETO)).toBe(7);
    const acceso = await firmarAcceso({ usuarioId: 7, sesionId: 3 }, SECRETO);
    expect(await verificarMfa(acceso, SECRETO)).toBeNull();
  });

  it('rechaza un token vencido', async () => {
    const vencido = await new SignJWT({ sid: 3, rol: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('7')
      .setIssuer('vectixia-inmora')
      .setAudience('acceso')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(SECRETO));
    expect(await verificarAcceso(vencido, SECRETO)).toBeNull();
  });

  it('rechaza alg "none" y una sesión que no es un número', async () => {
    const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"sub":"1","sid":1,"rol":"admin","iss":"vectixia-inmora","aud":"acceso"}').toString('base64url')}.`;
    expect(await verificarAcceso(none, SECRETO)).toBeNull();
    const raro = await new SignJWT({ sid: 'tres' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('7')
      .setIssuer('vectixia-inmora')
      .setAudience('acceso')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(SECRETO));
    expect(await verificarAcceso(raro, SECRETO)).toBeNull();
  });
});

describe('refresh tokens y códigos de recuperación', () => {
  it('los tokens opacos son únicos y su hash depende del secreto', () => {
    const a = nuevoTokenOpaco();
    expect(a).not.toBe(nuevoTokenOpaco());
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(hashToken(a, SECRETO)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a, SECRETO)).not.toBe(hashToken(a, OTRO));
  });

  it('los códigos de recuperación tienen formato XXXXX-XXXXX legible', () => {
    const codigos = new Set(Array.from({ length: 200 }, nuevoCodigoRecuperacion));
    expect(codigos.size).toBe(200);
    for (const c of codigos) expect(c).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
  });

  it('normaliza lo que escribe la persona (minúsculas, espacios, sin guion)', () => {
    expect(normalizarCodigoRecuperacion(' abcde fghjk ')).toBe('ABCDE-FGHJK');
    expect(normalizarCodigoRecuperacion('ABCDEFGHJK')).toBe('ABCDE-FGHJK');
  });
});
