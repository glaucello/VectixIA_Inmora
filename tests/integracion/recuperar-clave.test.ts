// "Olvidé mi contraseña" del panel del equipo (y el desvío desde la recuperación del portal).
import { beforeAll, describe, expect, it } from 'vitest';
import * as login from '@/app/api/v1/auth/login/route';
import * as mfa from '@/app/api/v1/auth/mfa/route';
import * as confirmarRuta from '@/app/api/v1/auth/recuperar/confirmar/route';
import * as recuperarRuta from '@/app/api/v1/auth/recuperar/route';
import * as ingresarPortal from '@/app/api/v1/portal/ingresar/route';
import * as recuperarPortal from '@/app/api/v1/portal/recuperar/route';
import { codigoTotp, consulta, Navegador, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
type H = Parameters<Navegador['pedir']>[0];
let u: Sesion;

const pedir = (h: unknown, ruta: string, cuerpo: unknown, nav = new Navegador()) => nav.pedir(h as H, ruta, { cuerpo });
const borrarEspera = (id: number) => consulta('UPDATE enlaces_clave_usuario SET creado_en = creado_en - INTERVAL 2 MINUTE WHERE usuario_id = ?', [id]);

/** Correos encolados para el destinatario: plantilla y token del enlace, si tiene. */
async function correosPara(email: string) {
  const filas = await consulta<{ carga: string | { plantilla: string; variables: Record<string, string> } }>(
    `SELECT t.carga FROM trabajos t JOIN correos_enviados c ON c.id = JSON_EXTRACT(t.carga, '$.correoId')
      WHERE t.tipo = 'correo.enviar' AND t.estado = 'pendiente' AND c.destinatario = ? ORDER BY t.id`,
    [email],
  );
  return filas.map((f) => {
    const c = typeof f.carga === 'string' ? JSON.parse(f.carga) : f.carga;
    return { plantilla: c.plantilla as string, enlace: c.variables.enlace as string | undefined, token: c.variables.enlace?.split('#t=')[1] as string | undefined };
  });
}
const ultimoToken = async (email: string) => (await correosPara(email)).filter((c) => c.plantilla === 'equipo.recuperar_clave').at(-1)?.token;

beforeAll(async () => {
  u = await sesionCon('agente');
});

describe('recuperar la contraseña del panel', () => {
  it('responde siempre lo mismo y solo manda el enlace si el correo es del equipo', async () => {
    const nadie = await pedir(recuperarRuta.POST, '/api/v1/auth/recuperar', { email: 'nadie-del-equipo@ejemplo.com' });
    expect(nadie.estado).toBe(202);
    expect(await correosPara('nadie-del-equipo@ejemplo.com')).toEqual([]);

    const r = await pedir(recuperarRuta.POST, '/api/v1/auth/recuperar', { email: u.email.toUpperCase() });
    expect(r.estado).toBe(202);
    expect(r.datos).toEqual(nadie.datos);
    const [c] = await correosPara(u.email);
    expect(c!.plantilla).toBe('equipo.recuperar_clave');
    expect(c!.enlace).toMatch(/\/login\/recuperar\/nueva#t=[A-Za-z0-9_-]{20,}$/);
  });

  it('no manda otro enlace antes de un minuto, y uno nuevo anula el anterior', async () => {
    await pedir(recuperarRuta.POST, '/api/v1/auth/recuperar', { email: u.email });
    expect((await correosPara(u.email)).length).toBe(1);
    const viejo = await ultimoToken(u.email);
    await borrarEspera(u.id);
    await pedir(recuperarRuta.POST, '/api/v1/auth/recuperar', { email: u.email });
    expect((await correosPara(u.email)).length).toBe(2);
    const r = await pedir(confirmarRuta.POST, '/api/v1/auth/recuperar/confirmar', { token: viejo, nueva: 'una-clave-nueva-larga' });
    expect(r.estado).toBe(400);
    expect(r.datos.error.codigo).toBe('enlace_invalido');
  });

  it('exige el largo mínimo, cambia la contraseña, cierra sesiones y avisa; el enlace sirve una sola vez', async () => {
    const token = (await ultimoToken(u.email))!;
    expect((await pedir(confirmarRuta.POST, '/api/v1/auth/recuperar/confirmar', { token, nueva: 'corta' })).estado).toBe(400);

    const nav = new Navegador();
    const r = await pedir(confirmarRuta.POST, '/api/v1/auth/recuperar/confirmar', { token, nueva: 'una-clave-nueva-larga' }, nav);
    expect(r.estado).toBe(200);
    expect(nav.cookies.size).toBe(0); // no abre sesión
    const [s] = await consulta<{ n: number }>('SELECT COUNT(*) AS n FROM sesiones WHERE usuario_id = ? AND revocada_en IS NULL', [u.id]);
    expect(Number(s!.n)).toBe(0);
    expect((await correosPara(u.email)).at(-1)!.plantilla).toBe('equipo.clave_cambiada');
    expect((await pedir(confirmarRuta.POST, '/api/v1/auth/recuperar/confirmar', { token, nueva: 'otra-clave-nueva-larga' })).estado).toBe(400);
  });

  it('después hay que ingresar con la contraseña nueva y el segundo factor', async () => {
    const nav = new Navegador();
    expect((await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: u.clave } })).estado).toBe(401);
    const l = await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: 'una-clave-nueva-larga' } });
    expect(l.estado).toBe(200);
    expect(l.datos.siguiente).toBe('mfa');
    expect((await nav.pedir(mfa.POST, '/api/v1/auth/mfa', { cuerpo: { codigo: codigoTotp(u.secreto, 1) } })).estado).toBe(200);
  });

  it('un enlace vencido no sirve', async () => {
    await borrarEspera(u.id);
    await pedir(recuperarRuta.POST, '/api/v1/auth/recuperar', { email: u.email });
    const token = (await ultimoToken(u.email))!;
    await consulta('UPDATE enlaces_clave_usuario SET expira_en = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE usuario_id = ? AND usado_en IS NULL', [u.id]);
    expect((await pedir(confirmarRuta.POST, '/api/v1/auth/recuperar/confirmar', { token, nueva: 'otra-clave-nueva-larga' })).estado).toBe(400);
  });

  it('un usuario inactivo no recibe el enlace', async () => {
    const otro = await sesionCon('agente');
    await consulta('UPDATE usuarios SET activo = 0 WHERE id = ?', [otro.id]);
    await pedir(recuperarRuta.POST, '/api/v1/auth/recuperar', { email: otro.email });
    expect(await correosPara(otro.email)).toEqual([]);
  });

  it('desde la recuperación del portal, un correo del equipo sin cuenta de cliente recibe el enlace del panel', async () => {
    const otro = await sesionCon('agente');
    const r = await pedir(recuperarPortal.POST, '/api/v1/portal/recuperar', { email: otro.email });
    expect(r.estado).toBe(202);
    expect((await correosPara(otro.email)).map((c) => c.plantilla)).toEqual(['equipo.recuperar_clave']);
  });

  it('en el ingreso del portal, el usuario del equipo con su contraseña correcta recibe el aviso de ir al panel', async () => {
    const otro = await sesionCon('agente');
    const bien = await pedir(ingresarPortal.POST, '/api/v1/portal/ingresar', { email: otro.email, clave: otro.clave });
    expect([bien.estado, bien.datos.error.codigo]).toEqual([409, 'cuenta_equipo']);
    // Con la contraseña mal, lo mismo que cualquier correo inexistente, y cuenta como intento fallido del equipo.
    const mal = await pedir(ingresarPortal.POST, '/api/v1/portal/ingresar', { email: otro.email, clave: 'no-es-la-clave' });
    const nadie = await pedir(ingresarPortal.POST, '/api/v1/portal/ingresar', { email: 'nadie-del-equipo@ejemplo.com', clave: 'no-es-la-clave' });
    expect([mal.estado, mal.datos.error.codigo]).toEqual([nadie.estado, nadie.datos.error.codigo]);
    const [f] = await consulta<{ intentos_fallidos: number }>('SELECT intentos_fallidos FROM usuarios WHERE id = ?', [otro.id]);
    expect(Number(f!.intentos_fallidos)).toBe(1);
    // Bloqueado, el portal no dice nada distinto aunque la contraseña sea correcta.
    await consulta('UPDATE usuarios SET bloqueado_hasta = UTC_TIMESTAMP(3) + INTERVAL 10 MINUTE WHERE id = ?', [otro.id]);
    expect((await pedir(ingresarPortal.POST, '/api/v1/portal/ingresar', { email: otro.email, clave: otro.clave })).datos.error.codigo).toBe('credenciales');
  });
});
