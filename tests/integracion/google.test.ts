// "Ingresar con Google" (cuentas del portal), sin salir a internet: el token de Google y sus claves
// públicas se simulan con claves generadas acá. Prueba el protocolo (state, PKCE, nonce, firma,
// audiencia) y qué pasa con las cuentas (alta, vínculo por correo, conflicto).
import { createHash } from 'node:crypto';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import * as inicioRuta from '@/app/api/v1/portal/google/route';
import * as vueltaRuta from '@/app/api/v1/portal/google/vuelta/route';
import { completar, destinoSeguro, iniciar, type ClienteGoogle, type Dependencias } from '@/server/servicios/google';
import { cuentaDeSesion, ingresarConGoogle } from '@/server/servicios/portal';
import { consulta, Navegador } from './ayudas';

const cliente: ClienteGoogle = { id: 'prueba-123.apps.googleusercontent.com', secreto: 'secreto-de-prueba', base: 'https://inmobiliaria.test' };
const ctx = { ip: '127.0.0.1', agente: 'vitest' };
const marca = Date.now().toString(36);
let privada: CryptoKey;
let jwks: { keys: JWK[] };
let otraPrivada: CryptoKey;

beforeAll(async () => {
  const par = await generateKeyPair('RS256');
  privada = par.privateKey;
  jwks = { keys: [{ ...(await exportJWK(par.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }] };
  otraPrivada = (await generateKeyPair('RS256')).privateKey;
});

const idToken = (claims: Record<string, unknown>, o: { clave?: CryptoKey; aud?: string; iss?: string } = {}) =>
  new SignJWT({ email_verified: true, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(o.iss ?? 'https://accounts.google.com')
    .setAudience(o.aud ?? cliente.id)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(o.clave ?? privada);

/** Simula el canje del código: verifica lo que manda el servidor y devuelve el token dado. */
function dependencias(token: string, controles: (cuerpo: URLSearchParams) => void = () => {}): Dependencias {
  return {
    claves: createLocalJWKSet(jwks),
    fetch: (async (url: string, init: RequestInit) => {
      expect(url).toBe('https://oauth2.googleapis.com/token');
      controles(new URLSearchParams(String(init.body)));
      return new Response(JSON.stringify({ id_token: token, access_token: 'x' }), { status: 200 });
    }) as unknown as typeof fetch,
  };
}

/** Arranca el flujo y devuelve lo que traería la vuelta (state de la URL, nonce y cookie). */
function arrancar(destino: string | null = null) {
  const r = iniciar(destino, cliente);
  const u = new URL(r.url);
  return { u, cookie: r.cookie, state: u.searchParams.get('state')!, nonce: u.searchParams.get('nonce')!, desafio: u.searchParams.get('code_challenge')! };
}

describe('protocolo', () => {
  it('manda a Google con state, nonce y PKCE S256, y la vuelta registrada', () => {
    const { u } = arrancar('/propiedad/p-0001-algo');
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(u.searchParams.get('client_id')).toBe(cliente.id);
    expect(u.searchParams.get('redirect_uri')).toBe('https://inmobiliaria.test/api/v1/portal/google/vuelta');
    expect(u.searchParams.get('scope')).toBe('openid email profile');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('state')!.length).toBeGreaterThan(20);
  });

  it('canjea el código con el verificador PKCE y devuelve los datos verificados', async () => {
    const f = arrancar('/buscar?op=venta');
    const token = await idToken({ sub: `g-${marca}-1`, email: `Ana.${marca}@gmail.com`, given_name: 'Ana', family_name: 'Pérez', nonce: f.nonce });
    const r = await completar({ code: 'codigo', state: f.state, error: null }, f.cookie, cliente, dependencias(token, (b) => {
      expect(b.get('code')).toBe('codigo');
      expect(b.get('grant_type')).toBe('authorization_code');
      // El verificador que viaja corresponde al desafío que se mandó al principio.
      expect(createHash('sha256').update(b.get('code_verifier')!).digest('base64url')).toBe(f.desafio);
    }));
    expect(r.destino).toBe('/buscar?op=venta');
    expect(r.datos).toEqual({ sub: `g-${marca}-1`, email: `Ana.${marca}@gmail.com`, nombre: 'Ana', apellido: 'Pérez' });
  });

  it('rechaza state distinto, sin cookie, nonce ajeno, firma ajena, otra audiencia, otro emisor y correo sin verificar', async () => {
    const f = arrancar();
    const ok = { sub: 'g-x', email: 'x@gmail.com', nonce: f.nonce };
    const intento = async (token: string, q: { state?: string; sinCookie?: boolean } = {}) =>
      completar({ code: 'c', state: q.state ?? f.state, error: null }, q.sinCookie ? undefined : f.cookie, cliente, dependencias(token)).then(
        () => 'paso',
        (e: { codigo: string }) => e.codigo,
      );
    expect(await intento(await idToken(ok), { state: 'otro' })).toBe('google_fallo');
    expect(await intento(await idToken(ok), { sinCookie: true })).toBe('google_fallo');
    expect(await intento(await idToken({ ...ok, nonce: 'otro' }))).toBe('google_fallo');
    expect(await intento(await idToken(ok, { clave: otraPrivada }))).toBe('google_fallo');
    expect(await intento(await idToken(ok, { aud: 'otra-app.apps.googleusercontent.com' }))).toBe('google_fallo');
    expect(await intento(await idToken(ok, { iss: 'https://evil.test' }))).toBe('google_fallo');
    expect(await intento(await idToken({ ...ok, email_verified: false }))).toBe('google_sin_email');
    expect(await completar({ code: null, state: null, error: 'access_denied' }, f.cookie, cliente, dependencias('')).catch((e) => e.codigo)).toBe('google_cancelado');
  });

  it('solo acepta destinos internos', () => {
    expect(destinoSeguro('/propiedad/p-1')).toBe('/propiedad/p-1');
    for (const malo of ['https://evil.test', '//evil.test', '/\\evil.test', '/api/v1/portal/salir', null]) expect(destinoSeguro(malo)).toBe('/portal/mi-cuenta');
  });
});

describe('cuentas', () => {
  it('la primera vez crea la cuenta verificada, sin contraseña y con el consentimiento; después entra a la misma', async () => {
    const email = `nueva.${marca}@gmail.com`;
    const s1 = await ingresarConGoogle({ sub: `g-${marca}-nueva`, email, nombre: 'Nueva', apellido: null }, ctx);
    const c1 = await cuentaDeSesion(s1);
    expect(c1).toMatchObject({ email, nombre: 'Nueva' });
    const [fila] = await consulta<{ password_hash: string | null; email_verificado_en: Date | null; google_sub: string; persona_id: number }>('SELECT password_hash, email_verificado_en, google_sub, persona_id FROM cuentas_portal WHERE id = ?', [c1!.id]);
    expect(fila!.password_hash).toBeNull();
    expect(fila!.email_verificado_en).not.toBeNull();
    const cons = await consulta<{ finalidad: string; otorgado: number }>('SELECT finalidad, otorgado FROM consentimientos WHERE persona_id = ? ORDER BY id', [fila!.persona_id]);
    expect(cons.map((c) => [c.finalidad, c.otorgado])).toEqual([
      ['tratamiento_datos', 1],
      ['comunicaciones_comerciales', 0],
    ]);
    // Aunque cambie el correo en Google, el identificador estable lleva a la misma cuenta.
    const s2 = await ingresarConGoogle({ sub: `g-${marca}-nueva`, email: `otro.${marca}@gmail.com`, nombre: 'Nueva', apellido: null }, ctx);
    expect((await cuentaDeSesion(s2))!.id).toBe(c1!.id);
  });

  it('vincula una cuenta existente del mismo correo (y la da por verificada); no pisa otra cuenta de Google', async () => {
    const email = `existente.${marca}@gmail.com`;
    const persona = (await consulta("INSERT INTO personas (nombre, email, origen) VALUES ('Existente', ?, 'web')", [email])) as unknown as { insertId: number };
    const cuenta = (await consulta("INSERT INTO cuentas_portal (persona_id, email, password_hash) VALUES (?, ?, 'hash-de-prueba')", [persona.insertId, email])) as unknown as { insertId: number };
    const s = await ingresarConGoogle({ sub: `g-${marca}-ex`, email: email.toUpperCase(), nombre: 'Existente', apellido: null }, ctx);
    expect((await cuentaDeSesion(s))!.id).toBe(cuenta.insertId);
    const [f] = await consulta<{ google_sub: string; email_verificado_en: Date | null; password_hash: string }>('SELECT google_sub, email_verificado_en, password_hash FROM cuentas_portal WHERE id = ?', [cuenta.insertId]);
    expect(f).toMatchObject({ google_sub: `g-${marca}-ex`, password_hash: 'hash-de-prueba' });
    expect(f!.email_verificado_en).not.toBeNull();
    await expect(ingresarConGoogle({ sub: `g-${marca}-intruso`, email, nombre: 'X', apellido: null }, ctx)).rejects.toMatchObject({ codigo: 'google_otra_cuenta' });
  });
});

describe('rutas sin Google configurado', () => {
  it('el inicio responde 404 y la vuelta lleva al ingreso con el motivo, sin sesión', async () => {
    const nav = new Navegador();
    const a = await nav.pedir(inicioRuta.GET as never, '/api/v1/portal/google', { metodo: 'GET' });
    expect(a.estado).toBe(404);
    const v = await nav.pedir(vueltaRuta.GET as never, '/api/v1/portal/google/vuelta?code=x&state=y', { metodo: 'GET' });
    expect(v.estado).toBe(303);
    expect(v.res.headers.get('location')).toMatch(/\/portal\/ingresar\?google=no_encontrado$/);
    expect(v.res.headers.get('set-cookie') ?? '').not.toMatch(/inm_portal=[^;]/);
  });
});
