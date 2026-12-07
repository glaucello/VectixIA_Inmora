import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { config } from '../config';
import { ErrorApp } from './errores';
import type { DatosGoogle } from './portal';

// "Ingresar con Google" para las cuentas del portal (P-9): flujo de código de OpenID Connect con
// PKCE, state y nonce. El ID token se verifica con las claves públicas de Google (jose, sin otra
// librería): firma, emisor, audiencia (nuestro client ID), vencimiento y nonce. Sin las variables
// GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET el botón no aparece y estas rutas responden 404.

const AUTORIZACION = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const CLAVES = 'https://www.googleapis.com/oauth2/v3/certs';
const EMISORES = ['https://accounts.google.com', 'accounts.google.com'];

export interface ClienteGoogle {
  id: string;
  secreto: string;
  /** Dirección pública del sitio (APP_URL): con ella se arma la URL de vuelta registrada en Google. */
  base: string;
}

/** Para las pruebas: se reemplazan el pedido al token de Google y sus claves públicas. */
export interface Dependencias {
  fetch: typeof fetch;
  claves: JWTVerifyGetKey;
}

let clavesGoogle: JWTVerifyGetKey | null = null;
const dependencias = (): Dependencias => ({ fetch, claves: (clavesGoogle ??= createRemoteJWKSet(new URL(CLAVES))) });

export function clienteGoogle(): ClienteGoogle | null {
  const c = config();
  if (!c.GOOGLE_CLIENT_ID || !c.GOOGLE_CLIENT_SECRET || !c.APP_URL) return null;
  return { id: c.GOOGLE_CLIENT_ID, secreto: c.GOOGLE_CLIENT_SECRET, base: c.APP_URL.replace(/\/$/, '') };
}
export const googleDisponible = () => clienteGoogle() !== null;

const noDisponible = () => new ErrorApp(404, 'no_encontrado', 'El ingreso con Google no está disponible.');
const fallo = () => new ErrorApp(400, 'google_fallo', 'No pudimos completar el ingreso con Google. Probá de nuevo.');
const b64 = (b: Buffer) => b.toString('base64url');
export const urlVuelta = (c: ClienteGoogle) => `${c.base}/api/v1/portal/google/vuelta`;

/** Solo destinos internos del portal (evita usar el ingreso como redirección abierta). */
export function destinoSeguro(v: string | null | undefined): string {
  if (!v || !v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\') || v.startsWith('/api/')) return '/portal/mi-cuenta';
  return v.slice(0, 300);
}

interface Pendiente {
  state: string;
  nonce: string;
  verificador: string;
  destino: string;
}

/** Arma la dirección de Google y lo que hay que recordar hasta la vuelta (va en una cookie httpOnly). */
export function iniciar(destino: string | null, c = clienteGoogle()): { url: string; cookie: string } {
  if (!c) throw noDisponible();
  const p: Pendiente = { state: b64(randomBytes(24)), nonce: b64(randomBytes(24)), verificador: b64(randomBytes(48)), destino: destinoSeguro(destino) };
  const u = new URL(AUTORIZACION);
  u.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: urlVuelta(c),
    response_type: 'code',
    scope: 'openid email profile',
    state: p.state,
    nonce: p.nonce,
    code_challenge: b64(createHash('sha256').update(p.verificador).digest()),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { url: u.toString(), cookie: b64(Buffer.from(JSON.stringify(p))) };
}

function leerPendiente(cookie: string | undefined): Pendiente | null {
  if (!cookie || cookie.length > 2000) return null;
  try {
    const p = JSON.parse(Buffer.from(cookie, 'base64url').toString('utf8')) as Pendiente;
    return typeof p.state === 'string' && typeof p.nonce === 'string' && typeof p.verificador === 'string' ? { ...p, destino: destinoSeguro(p.destino) } : null;
  } catch {
    return null;
  }
}

/**
 * Vuelta de Google: compara el state con la cookie, canjea el código (con el verificador PKCE),
 * verifica el ID token y devuelve los datos de la persona y a dónde llevarla.
 */
export async function completar(q: { code: string | null; state: string | null; error: string | null }, cookie: string | undefined, c = clienteGoogle(), d = dependencias()): Promise<{ datos: DatosGoogle; destino: string }> {
  if (!c) throw noDisponible();
  const p = leerPendiente(cookie);
  if (q.error) throw new ErrorApp(400, 'google_cancelado', 'Cancelaste el ingreso con Google.');
  if (!p || !q.state || q.state !== p.state || !q.code) throw fallo();

  const r = await d.fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: q.code, client_id: c.id, client_secret: c.secreto, redirect_uri: urlVuelta(c), grant_type: 'authorization_code', code_verifier: p.verificador }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    console.warn('[google] el canje del código falló', r.status);
    throw fallo();
  }
  const { id_token: idToken } = (await r.json()) as { id_token?: string };
  if (!idToken) throw fallo();

  let claims: Record<string, unknown>;
  try {
    ({ payload: claims } = await jwtVerify(idToken, d.claves, { issuer: EMISORES, audience: c.id, algorithms: ['RS256'], clockTolerance: 60 }));
  } catch (e) {
    console.warn('[google] ID token inválido', (e as Error).message);
    throw fallo();
  }
  if (claims.nonce !== p.nonce) throw fallo();
  const email = typeof claims.email === 'string' ? claims.email : '';
  if (!email || claims.email_verified !== true) throw new ErrorApp(400, 'google_sin_email', 'Tu cuenta de Google no tiene un correo verificado. Registrate con correo y contraseña.');
  if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 64) throw fallo();
  const nombre = (typeof claims.given_name === 'string' && claims.given_name) || (typeof claims.name === 'string' && claims.name) || email.split('@')[0]!;
  const apellido = typeof claims.family_name === 'string' ? claims.family_name : null;
  return { datos: { sub: claims.sub, email, nombre, apellido }, destino: p.destino };
}
