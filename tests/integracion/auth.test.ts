import { readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as login from '@/app/api/v1/auth/login/route';
import * as mfa from '@/app/api/v1/auth/mfa/route';
import * as alta from '@/app/api/v1/auth/mfa/alta/route';
import * as confirmar from '@/app/api/v1/auth/mfa/alta/confirmar/route';
import * as renovar from '@/app/api/v1/auth/renovar/route';
import * as salir from '@/app/api/v1/auth/salir/route';
import * as yo from '@/app/api/v1/yo/route';
import * as salud from '@/app/api/v1/salud/route';
import { MENSAJE_LOGIN } from '@/server/servicios/auth';
import { codigoTotp, consulta, Navegador, sesionCon, usuarioNuevo } from './ayudas';

afterEach(() => {
  vi.useRealTimers();
});

/** Avanza el reloj de la app (no el de MySQL) para pasar a otra ventana TOTP o vencer la gracia del refresh. */
function adelantarReloj(segundos: number) {
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
  vi.setSystemTime(Date.now() + segundos * 1000);
}

const usuarioConSesion = sesionCon;

describe('salud', () => {
  it('responde ok con la base y la versión del esquema', async () => {
    const r = await salud.GET();
    expect(r.status).toBe(200);
    const d = await r.json();
    const ultima = readdirSync('db/migraciones').filter((x) => x.endsWith('.sql')).sort().at(-1);
    expect(d).toMatchObject({ estado: 'ok', base: 'ok', esquema: ultima });
  });
});

describe('primer ingreso: alta obligatoria del segundo factor', () => {
  it('clave correcta → alta de MFA → códigos de recuperación → sesión', async () => {
    const u = await usuarioNuevo('agente');
    const nav = new Navegador();

    const l = await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email.toUpperCase(), clave: u.clave } });
    expect(l.estado).toBe(200);
    expect(l.datos).toEqual({ siguiente: 'alta-mfa' });
    expect(nav.cookies.has('inm_mfa')).toBe(true);
    expect(nav.cookies.has('inm_acceso')).toBe(false); // la clave sola no da acceso

    // Sin el segundo factor, no hay acceso.
    expect((await nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(401);

    const a = await nav.pedir(alta.POST, '/api/v1/auth/mfa/alta');
    expect(a.estado).toBe(200);
    expect(a.datos.secreto).toMatch(/^[A-Z2-7]{32}$/);
    expect(a.datos.qrSvg).toContain('<svg');

    // En la base el secreto queda cifrado, nunca en texto plano.
    const [fila] = await consulta<{ p: Buffer }>('SELECT mfa_secreto_pendiente AS p FROM usuarios WHERE id = ?', [u.id]);
    expect(fila!.p.toString('latin1')).not.toContain(a.datos.secreto);

    const malo = await nav.pedir(confirmar.POST, '/api/v1/auth/mfa/alta/confirmar', { cuerpo: { codigo: '000000' } });
    expect(malo.estado).toBe(401);

    const c = await nav.pedir(confirmar.POST, '/api/v1/auth/mfa/alta/confirmar', { cuerpo: { codigo: codigoTotp(a.datos.secreto) } });
    expect(c.estado).toBe(200);
    expect(c.datos.codigosRecuperacion).toHaveLength(10);
    expect(c.datos.destino).toBe('/panel');

    // Cookies de sesión: httpOnly + SameSite=Strict; el refresh solo viaja a /api/v1/auth.
    const set = c.res.headers.getSetCookie();
    const acceso = set.find((s) => s.startsWith('inm_acceso='))!;
    const refresh = set.find((s) => s.startsWith('inm_refresh='))!;
    expect(acceso).toMatch(/HttpOnly/i);
    expect(acceso).toMatch(/SameSite=Strict/i);
    expect(refresh).toMatch(/Path=\/api\/v1\/auth/);

    const y = await nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' });
    expect(y.estado).toBe(200);
    expect(y.datos.usuario).toMatchObject({ email: u.email, roles: ['Agente'] });
    expect(y.datos.permisos).toContainEqual({ permiso: 'propiedades.editar', alcance: 'propios' });
    expect(y.datos.permisos.map((p: { permiso: string }) => p.permiso)).not.toContain('usuarios.gestionar');

    // Los códigos de recuperación se guardan solo como hash.
    const codigos = await consulta<{ codigo_hash: string }>('SELECT codigo_hash FROM codigos_recuperacion WHERE usuario_id = ?', [u.id]);
    expect(codigos).toHaveLength(10);
    expect(codigos.map((x) => x.codigo_hash)).not.toContain(c.datos.codigosRecuperacion[0]);
  });
});

describe('login', () => {
  it('el mensaje de error es el mismo si falla el correo o la clave', async () => {
    const u = await usuarioNuevo();
    const nav = new Navegador();
    const sinCorreo = await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: 'nadie@ejemplo.com', clave: u.clave } });
    const claveMala = await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: 'otra-clave-cualquiera' } });
    expect(sinCorreo.estado).toBe(401);
    expect(claveMala.estado).toBe(401);
    expect(sinCorreo.datos).toEqual(claveMala.datos);
    expect(sinCorreo.datos.error.mensaje).toBe(MENSAJE_LOGIN);
  });

  it('bloquea la cuenta tras 5 intentos fallidos, aunque después llegue la clave correcta', async () => {
    const u = await usuarioNuevo();
    const nav = new Navegador();
    for (let i = 0; i < 5; i++) {
      expect((await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: `mala-${i}` } })).estado).toBe(401);
    }
    const r = await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: u.clave } });
    expect(r.estado).toBe(401);
    expect(r.datos.error.mensaje).toBe(MENSAJE_LOGIN); // no revela que está bloqueada
    const [f] = await consulta<{ b: Date | null }>('SELECT bloqueado_hasta AS b FROM usuarios WHERE id = ?', [u.id]);
    expect(f!.b).not.toBeNull();
    const auditoria = await consulta('SELECT accion FROM auditoria WHERE usuario_id = ? AND accion = ?', [u.id, 'cuenta_bloqueada']);
    expect(auditoria).toHaveLength(1);
  });

  it('valida los datos con Zod (400)', async () => {
    const nav = new Navegador();
    const r = await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: 'a@b.com' } });
    expect(r.estado).toBe(400);
    expect(r.datos.error.codigo).toBe('validacion');
  });
});

describe('segundo factor en ingresos posteriores', () => {
  it('pide el código, rechaza uno ya usado y acepta uno nuevo', async () => {
    const u = await usuarioConSesion();
    const nav = new Navegador();
    const l = await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: u.clave } });
    expect(l.datos).toEqual({ siguiente: 'mfa' });

    // El código del alta (mismo paso de 30 s) ya se consumió: no se puede repetir.
    const repetido = await nav.pedir(mfa.POST, '/api/v1/auth/mfa', { cuerpo: { codigo: codigoTotp(u.secreto) } });
    expect(repetido.estado).toBe(401);

    adelantarReloj(30);
    const ok = await nav.pedir(mfa.POST, '/api/v1/auth/mfa', { cuerpo: { codigo: codigoTotp(u.secreto) } });
    expect(ok.estado).toBe(200);
    expect(nav.cookies.has('inm_acceso')).toBe(true);
    expect(nav.cookies.has('inm_mfa')).toBe(false);
  });

  it('sin el paso de la clave (o vencido) no se puede verificar el código', async () => {
    const u = await usuarioConSesion();
    const nav = new Navegador();
    adelantarReloj(30);
    const r = await nav.pedir(mfa.POST, '/api/v1/auth/mfa', { cuerpo: { codigo: codigoTotp(u.secreto) } });
    expect(r.estado).toBe(401);
    expect(r.datos.error.codigo).toBe('paso_vencido');
  });

  it('un código de recuperación sirve una sola vez', async () => {
    const u = await usuarioConSesion();
    const usar = async () => {
      const nav = new Navegador();
      await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: u.clave } });
      return nav.pedir(mfa.POST, '/api/v1/auth/mfa', { cuerpo: { codigoRecuperacion: u.codigos[0]!.toLowerCase() } });
    };
    expect((await usar()).estado).toBe(200);
    expect((await usar()).estado).toBe(401);
  });

  it('5 códigos erróneos bloquean la cuenta', async () => {
    const u = await usuarioConSesion();
    const nav = new Navegador();
    await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: u.clave } });
    let ultimo = 0;
    for (let i = 0; i < 5; i++) ultimo = (await nav.pedir(mfa.POST, '/api/v1/auth/mfa', { cuerpo: { codigo: '123456' } })).estado;
    expect(ultimo).toBe(423);
    adelantarReloj(30);
    const r = await nav.pedir(mfa.POST, '/api/v1/auth/mfa', { cuerpo: { codigo: codigoTotp(u.secreto) } });
    expect(r.estado).toBe(423);
  });
});

describe('renovación y cierre de sesión', () => {
  it('rota el refresh token en cada renovación', async () => {
    const u = await usuarioConSesion();
    const refresh1 = u.nav.cookies.get('inm_refresh');
    const r = await u.nav.pedir(renovar.POST, '/api/v1/auth/renovar');
    expect(r.estado).toBe(200);
    expect(u.nav.cookies.get('inm_refresh')).not.toBe(refresh1);
    expect((await u.nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(200);
  });

  it('reusar un refresh ya rotado revoca toda la sesión', async () => {
    const u = await usuarioConSesion();
    const viejo = u.nav.cookies.get('inm_refresh')!;
    await u.nav.pedir(renovar.POST, '/api/v1/auth/renovar');

    adelantarReloj(11); // fuera de la gracia de 10 s para pestañas simultáneas
    const atacante = new Navegador();
    atacante.cookies.set('inm_refresh', viejo);
    expect((await atacante.pedir(renovar.POST, '/api/v1/auth/renovar')).estado).toBe(401);

    // La sesión legítima también quedó revocada.
    expect((await u.nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(401);
    expect((await u.nav.pedir(renovar.POST, '/api/v1/auth/renovar')).estado).toBe(401);
    const a = await consulta('SELECT 1 FROM auditoria WHERE usuario_id = ? AND accion = ?', [u.id, 'refresh_reutilizado']);
    expect(a).toHaveLength(1);
  });

  it('dos pestañas que renuevan a la vez no revocan la sesión', async () => {
    const u = await usuarioConSesion();
    const viejo = u.nav.cookies.get('inm_refresh')!;
    await u.nav.pedir(renovar.POST, '/api/v1/auth/renovar');
    const otraPestana = new Navegador();
    otraPestana.cookies.set('inm_refresh', viejo);
    expect((await otraPestana.pedir(renovar.POST, '/api/v1/auth/renovar')).estado).toBe(401);
    expect((await u.nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(200);
  });

  it('cerrar sesión invalida el acceso y el refresh al instante', async () => {
    const u = await usuarioConSesion();
    const acceso = u.nav.cookies.get('inm_acceso')!;
    const refresh = u.nav.cookies.get('inm_refresh')!;
    expect((await u.nav.pedir(salir.POST, '/api/v1/auth/salir')).estado).toBe(200);
    expect(u.nav.cookies.size).toBe(0);

    const copia = new Navegador();
    copia.cookies.set('inm_acceso', acceso);
    copia.cookies.set('inm_refresh', refresh);
    expect((await copia.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(401);
    expect((await copia.pedir(renovar.POST, '/api/v1/auth/renovar')).estado).toBe(401);
  });

  it('GET /renovar solo redirige a rutas internas', async () => {
    const u = await usuarioConSesion();
    const r = await u.nav.pedir(renovar.GET as never, '/api/v1/auth/renovar?siguiente=//malicioso.com/x', { metodo: 'GET' });
    expect(r.estado).toBe(303);
    expect(new URL(r.res.headers.get('location')!).host).toBe('localhost:3000');
  });
});

describe('controles del servidor (sin depender del proxy)', () => {
  it('sin sesión, la API responde 401 aunque se manipulen cabeceras internas de Next', async () => {
    const nav = new Navegador();
    const r = await nav.pedir(yo.GET, '/api/v1/yo', {
      metodo: 'GET',
      cabeceras: { 'x-middleware-subrequest': 'src/proxy:src/proxy:src/proxy:src/proxy:src/proxy', 'x-nonce': 'x' },
    });
    expect(r.estado).toBe(401);
  });

  it('un token de acceso inventado no sirve', async () => {
    const nav = new Navegador();
    nav.cookies.set('inm_acceso', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.firma');
    expect((await nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(401);
  });

  it('rechaza pedidos de otro origen (CSRF)', async () => {
    const u = await usuarioNuevo();
    const nav = new Navegador();
    const ajeno = await nav.pedir(login.POST, '/api/v1/auth/login', {
      cuerpo: { email: u.email, clave: u.clave },
      cabeceras: { origin: 'https://sitio-malicioso.com' },
    });
    expect(ajeno.estado).toBe(403);
    const sinOrigen = await nav.pedir(login.POST, '/api/v1/auth/login', {
      cuerpo: { email: u.email, clave: u.clave },
      cabeceras: { origin: '' },
    });
    expect(sinOrigen.estado).toBe(403);
  });

  it('dar de baja a un usuario corta su sesión en el siguiente pedido', async () => {
    const u = await usuarioConSesion();
    await consulta('UPDATE usuarios SET activo = 0 WHERE id = ?', [u.id]);
    expect((await u.nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(401);
  });

  it('los roles se leen de la base: un cambio rige sin volver a iniciar sesión', async () => {
    const u = await usuarioConSesion('agente');
    await consulta("UPDATE usuario_roles SET rol_id = (SELECT id FROM roles WHERE clave = 'administracion') WHERE usuario_id = ?", [u.id]);
    const r = await u.nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' });
    expect(r.datos.usuario.roles).toEqual(['Administración']);
    const permisos = r.datos.permisos.map((p: { permiso: string }) => p.permiso);
    expect(permisos).toContain('cobros.registrar');
    expect(permisos).not.toContain('visitas.gestionar');
  });

  it('con dos roles se suman los permisos y gana el alcance más amplio', async () => {
    const u = await usuarioConSesion('agente');
    await consulta("INSERT INTO usuario_roles (usuario_id, rol_id) SELECT ?, id FROM roles WHERE clave = 'tasador'", [u.id]);
    const r = await u.nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' });
    expect(r.datos.usuario.roles).toEqual(['Agente', 'Tasador / Captador']);
    // propiedades.ver: el agente lo tiene sobre lo propio y el tasador sobre todo → todo.
    expect(r.datos.permisos).toContainEqual({ permiso: 'propiedades.ver', alcance: 'todos' });
    expect(r.datos.permisos).toContainEqual({ permiso: 'tasaciones.gestionar', alcance: 'todos' });
  });

  it('una persona sin roles inicia sesión pero no tiene ningún permiso', async () => {
    const u = await usuarioConSesion('agente');
    await consulta('DELETE FROM usuario_roles WHERE usuario_id = ?', [u.id]);
    const r = await u.nav.pedir(yo.GET, '/api/v1/yo', { metodo: 'GET' });
    expect(r.estado).toBe(200);
    expect(r.datos.permisos).toEqual([]);
  });
});
