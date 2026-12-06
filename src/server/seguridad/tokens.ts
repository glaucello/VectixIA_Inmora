// Tokens de la sesión (PLAN.md 4.6):
// - acceso: JWT HS256 de 15 minutos (jose), en cookie httpOnly.
// - mfa: JWT de 5 minutos que solo prueba que la clave fue correcta; no da acceso.
// - refresh: valor opaco al azar; en MySQL se guarda solo su HMAC-SHA256.
// Este módulo no importa nada de servidor pesado: también lo usa el proxy.
import { SignJWT, jwtVerify } from 'jose';

export const DURACION_ACCESO_S = 15 * 60;
export const DURACION_MFA_S = 5 * 60;
export const DURACION_REFRESH_S = 7 * 24 * 60 * 60; // se renueva con cada uso
export const DURACION_SESION_MAX_S = 30 * 24 * 60 * 60; // tope absoluto

const EMISOR = 'vectixia-inmora';
const clave = (s: string) => new TextEncoder().encode(s);

export interface DatosAcceso {
  usuarioId: number;
  sesionId: number;
}

export async function firmarAcceso(d: DatosAcceso, secreto: string): Promise<string> {
  // Los permisos NO viajan en el token: se leen de la base en cada pedido (roles y rol_permisos).
  return new SignJWT({ sid: d.sesionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(d.usuarioId))
    .setIssuer(EMISOR)
    .setAudience('acceso')
    .setIssuedAt()
    .setExpirationTime(`${DURACION_ACCESO_S}s`)
    .sign(clave(secreto));
}

export async function verificarAcceso(token: string, secreto: string): Promise<DatosAcceso | null> {
  try {
    const { payload } = await jwtVerify(token, clave(secreto), {
      issuer: EMISOR,
      audience: 'acceso',
      algorithms: ['HS256'],
    });
    const usuarioId = Number(payload.sub);
    const sesionId = Number(payload.sid);
    if (!Number.isSafeInteger(usuarioId) || !Number.isSafeInteger(sesionId)) return null;
    return { usuarioId, sesionId };
  } catch {
    return null;
  }
}

export async function firmarMfa(usuarioId: number, secreto: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(usuarioId))
    .setIssuer(EMISOR)
    .setAudience('mfa')
    .setIssuedAt()
    .setExpirationTime(`${DURACION_MFA_S}s`)
    .sign(clave(secreto));
}

export async function verificarMfa(token: string, secreto: string): Promise<number | null> {
  try {
    const { payload } = await jwtVerify(token, clave(secreto), {
      issuer: EMISOR,
      audience: 'mfa',
      algorithms: ['HS256'],
    });
    const id = Number(payload.sub);
    return Number.isSafeInteger(id) ? id : null;
  } catch {
    return null;
  }
}
