// Batería de seguridad (heredada del CRM v3, adaptada a los roles en tablas de Inmora).
// La matriz se arma sola: descubre todos los Route Handlers de /api/v1, lee de su código qué
// permiso exige cada método y, de la base, qué roles lo tienen. Una ruta nueva sin permiso
// declarado hace fallar la prueba.
import { SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import * as cuentaClave from '@/app/api/v1/cuenta/clave/route';
import * as yo from '@/app/api/v1/yo/route';
import { PERMISOS, type Permiso } from '@/dominio/permisos';
import { consulta, Navegador, sesionCon } from './ayudas';

type Modulo = Record<string, unknown>;
const modulos = import.meta.glob<Modulo>('/src/app/api/v1/**/route.ts', { eager: true });
const fuentes = import.meta.glob<string>('/src/app/api/v1/**/route.ts', { eager: true, query: '?raw', import: 'default' });

const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const ROLES = ['admin', 'gerencia', 'agente', 'tasador', 'administracion', 'soporte'] as const;
type ClaveRol = (typeof ROLES)[number];

/**
 * Rutas públicas o del flujo de acceso: auth y salud tienen sus pruebas en auth.test.ts; el logo público,
 * en marca.test.ts; el manifiesto y el ícono de la app, en app-agente.test.ts; la API de entrada (token Bearer, sin sesión), en crm.test.ts.
 */
const PUBLICAS = /\/api\/v1\/(auth\/|salud\/|marca\/logo\/|app\/(?:manifiesto|icono)\/|portal\/|entrada\/)/;
/** Rutas que piden sesión sin permiso en el handler; el servicio aplica el permiso indicado. */
const PERMISO_EN_SERVICIO: Record<string, Permiso | 'sesion'> = {
  'cuenta/clave POST': 'sesion',
  'cotizaciones GET': 'sesion',
  'maestros GET': 'sesion',
  'notificaciones GET': 'sesion',
  'notificaciones/leidas POST': 'sesion',
  'ubicaciones GET': 'sesion',
  'yo GET': 'sesion',
};

interface Caso {
  clave: string;
  metodo: (typeof METODOS)[number];
  handler: (req: never, ctx: never) => Promise<Response>;
  permiso: Permiso | 'sesion';
  params: Record<string, string>;
}

function casos(): Caso[] {
  const lista: Caso[] = [];
  for (const [archivo, mod] of Object.entries(modulos)) {
    if (PUBLICAS.test(archivo)) continue;
    const ruta = archivo.replace('/src/app/api/v1/', '').replace('/route.ts', '');
    const fuente = fuentes[archivo]!;
    const params = Object.fromEntries([...ruta.matchAll(/\[(\w+)\]/g)].map((m) => [m[1]!, '999999']));
    for (const metodo of METODOS) {
      if (typeof mod[metodo] !== 'function') continue;
      const clave = `${ruta.replace(/\[(\w+)\]/g, ':$1')} ${metodo}`;
      const bloque = fuente.split(/export const /).find((b) => b.startsWith(`${metodo} `)) ?? '';
      const declarado = /requerirSesionApi\(req, '([a-z_.]+)'\)/.exec(bloque)?.[1] as Permiso | undefined;
      const permiso = declarado ?? PERMISO_EN_SERVICIO[clave.replace(/:(\w+)/g, '[$1]')] ?? PERMISO_EN_SERVICIO[clave];
      if (!permiso) throw new Error(`La ruta ${clave} no declara permiso: agregalo en el handler o en PERMISO_EN_SERVICIO.`);
      if (permiso !== 'sesion' && !(PERMISOS as readonly string[]).includes(permiso)) throw new Error(`Permiso desconocido en ${clave}: ${permiso}`);
      lista.push({ clave, metodo, handler: mod[metodo] as Caso['handler'], permiso, params });
    }
  }
  return lista.sort((a, b) => a.clave.localeCompare(b.clave));
}

const TODOS = casos();
type Sesion = Awaited<ReturnType<typeof sesionCon>>;
const sesiones = {} as Record<ClaveRol, Sesion>;
/** Permisos de cada rol según la base (rol_permisos), que es la fuente de verdad. */
const permisosDeRol = {} as Record<ClaveRol, Set<string>>;

beforeAll(async () => {
  for (const r of ROLES) sesiones[r] = await sesionCon(r);
  const filas = await consulta<{ rol: ClaveRol; permiso: string }>(
    'SELECT r.clave AS rol, rp.permiso_clave AS permiso FROM rol_permisos rp JOIN roles r ON r.id = rp.rol_id',
  );
  for (const r of ROLES) permisosDeRol[r] = new Set(filas.filter((f) => f.rol === r).map((f) => f.permiso));
});

const pedir = (nav: Navegador, c: Caso) =>
  nav.pedir(c.handler as never, `/api/v1/${c.clave.split(' ')[0]}`, { metodo: c.metodo, params: c.params, cuerpo: c.metodo === 'GET' || c.metodo === 'DELETE' ? undefined : {} });

describe('permisos: el código y la base usan las mismas claves', () => {
  it('cada permiso del código existe en la tabla permisos y viceversa', async () => {
    const enBase = (await consulta<{ clave: string }>('SELECT clave FROM permisos ORDER BY clave')).map((p) => p.clave);
    expect(enBase).toEqual([...PERMISOS].sort());
  });

  it('los seis roles del sistema existen y el admin tiene todos los permisos', async () => {
    const roles = (await consulta<{ clave: string }>('SELECT clave FROM roles WHERE de_sistema = 1')).map((r) => r.clave).sort();
    expect(roles).toEqual([...ROLES].sort());
    expect([...permisosDeRol.admin].sort()).toEqual([...PERMISOS].sort());
  });
});

describe('matriz de permisos: rol contra cada endpoint de la API', () => {
  it('descubre las rutas de la API', () => {
    expect(TODOS.length).toBeGreaterThanOrEqual(2);
  });

  it.each(TODOS.map((c) => [c.clave, c] as const))('%s', async (_n, c) => {
    // Sin sesión: 401 siempre.
    expect((await pedir(new Navegador(), c)).estado, 'sin sesión').toBe(401);
    for (const rol of ROLES) {
      const permitido = c.permiso === 'sesion' || permisosDeRol[rol].has(c.permiso);
      const { estado } = await pedir(sesiones[rol].nav, c);
      if (permitido) expect([401, 403], `${rol} tiene ${c.permiso} y recibió ${estado}`).not.toContain(estado);
      else expect(estado, `${rol} no tiene ${c.permiso}`).toBe(403);
    }
  });
});

describe('tokens manipulados', () => {
  const secretoReal = () => process.env.JWT_ACCESS_SECRET!;
  const conToken = async (token: string) => {
    const nav = new Navegador();
    nav.cookies.set('inm_acceso', token);
    return (await nav.pedir(yo.GET as never, '/api/v1/yo', { metodo: 'GET' })).estado;
  };
  const base = () => new SignJWT({ sid: 1 }).setSubject(String(sesiones.agente.id)).setIssuer('vectixia-inmora').setAudience('acceso').setIssuedAt();

  it('vencido, sin firma (alg none), con otro secreto o con otra audiencia: 401', async () => {
    const vencido = await base().setProtectedHeader({ alg: 'HS256' }).setIssuedAt(1_600_000_000).setExpirationTime(1_600_000_900).sign(new TextEncoder().encode(secretoReal()));
    expect(await conToken(vencido)).toBe(401);
    const cuerpo = Buffer.from(JSON.stringify({ sub: String(sesiones.agente.id), sid: 1, iss: 'vectixia-inmora', aud: 'acceso', exp: 9_999_999_999 })).toString('base64url');
    expect(await conToken(`${Buffer.from('{"alg":"none"}').toString('base64url')}.${cuerpo}.`)).toBe(401);
    const otroSecreto = await base().setProtectedHeader({ alg: 'HS256' }).setExpirationTime('15m').sign(new TextEncoder().encode('x'.repeat(40)));
    expect(await conToken(otroSecreto)).toBe(401);
    const otraAudiencia = await base().setAudience('mfa').setProtectedHeader({ alg: 'HS256' }).setExpirationTime('15m').sign(new TextEncoder().encode(secretoReal()));
    expect(await conToken(otraAudiencia)).toBe(401);
  });

  it('un token bien firmado con una sesión que no es suya no da acceso', async () => {
    // Firmado con el secreto real, pero la sesión 1 no pertenece al agente: se rechaza.
    const ajeno = await base().setProtectedHeader({ alg: 'HS256' }).setExpirationTime('15m').sign(new TextEncoder().encode(secretoReal()));
    expect(await conToken(ajeno)).toBe(401);
  });

  it('un token viejo con "rol: admin" no da más permisos: se leen de la base', async () => {
    const s = sesiones.agente;
    const [fila] = await consulta<{ id: number }>('SELECT MAX(id) AS id FROM sesiones WHERE usuario_id = ?', [s.id]);
    const conRol = await new SignJWT({ sid: Number(fila!.id), rol: 'admin' })
      .setSubject(String(s.id))
      .setIssuer('vectixia-inmora')
      .setAudience('acceso')
      .setIssuedAt()
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(secretoReal()));
    const nav = new Navegador();
    nav.cookies.set('inm_acceso', conRol);
    const r = await nav.pedir(yo.GET as never, '/api/v1/yo', { metodo: 'GET' });
    expect(r.estado).toBe(200);
    expect(r.datos.permisos.map((p: { permiso: string }) => p.permiso)).not.toContain('usuarios.gestionar');
  });
});

describe('CSRF con sesión abierta', () => {
  it('una mutación con Origin ajeno o sin Origin se rechaza aunque la cookie sea válida', async () => {
    const s = sesiones.agente;
    const cuerpo = { actual: s.clave, nueva: 'clave-cambiada-por-ataque' };
    expect((await s.nav.pedir(cuentaClave.POST, '/api/v1/cuenta/clave', { cuerpo, cabeceras: { origin: 'https://sitio-malicioso.com' } })).estado).toBe(403);
    expect((await s.nav.pedir(cuentaClave.POST, '/api/v1/cuenta/clave', { cuerpo, cabeceras: { origin: '' } })).estado).toBe(403);
    // La contraseña sigue siendo la misma.
    const [u] = await consulta<{ auditoria: number }>("SELECT COUNT(*) AS auditoria FROM auditoria WHERE usuario_id = ? AND accion = 'clave_cambiada'", [s.id]);
    expect(Number(u!.auditoria)).toBe(0);
  });
});
