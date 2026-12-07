// Cuentas del portal (P-9) con la cola de trabajos y el envío de correos.
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as ingresarRuta from '@/app/api/v1/portal/ingresar/route';
import * as confirmarRuta from '@/app/api/v1/portal/recuperar/confirmar/route';
import * as recuperarRuta from '@/app/api/v1/portal/recuperar/route';
import * as registroRuta from '@/app/api/v1/portal/registro/route';
import * as reenviarRuta from '@/app/api/v1/portal/reenviar/route';
import * as salirRuta from '@/app/api/v1/portal/salir/route';
import * as verificarRuta from '@/app/api/v1/portal/verificar/route';
import * as yoPortal from '@/app/api/v1/portal/yo/route';
import * as yoBackoffice from '@/app/api/v1/yo/route';
import { pool } from '@/server/db';
import { encolar, ErrorDefinitivo, procesarUno } from '@/server/servicios/cola';
import { MANEJADORES } from '@/server/servicios/manejadores';
import { consulta, Navegador, sesionCon } from './ayudas';

const CARPETA = mkdtempSync(path.join(tmpdir(), 'inmora-correos-'));
process.env.CORREO_CARPETA = CARPETA;

beforeAll(async () => {
  // Trabajos que hayan quedado de corridas anteriores no deben mezclarse con estas pruebas.
  await pool().query("UPDATE trabajos SET estado = 'cancelado' WHERE estado IN ('pendiente','en_curso')");
});

let n = 0;
const correoNuevo = () => `persona${Date.now()}_${++n}@ejemplo.com`;
const CLAVE = 'una-clave-segura';
type H = Parameters<Navegador['pedir']>[0];
const pedir = (nav: Navegador, h: unknown, ruta: string, cuerpo?: unknown) => nav.pedir(h as H, ruta, cuerpo === undefined ? {} : { cuerpo });
const registrar = (email: string, extra: Record<string, unknown> = {}, nav = new Navegador()) =>
  pedir(nav, registroRuta.POST, '/api/v1/portal/registro', { nombre: 'Martina', apellido: 'Gómez', email, clave: CLAVE, aceptaPolitica: true, ...extra });
const ingresar = (email: string, clave = CLAVE, nav = new Navegador()) => pedir(nav, ingresarRuta.POST, '/api/v1/portal/ingresar', { email, clave });
const yo = (nav: Navegador) => nav.pedir(yoPortal.GET as H, '/api/v1/portal/yo', { metodo: 'GET' });

/** Correos encolados (pendientes) para un destinatario: plantilla y token del enlace, si tiene. */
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
const ultimoToken = async (email: string, plantilla: string) => (await correosPara(email)).filter((c) => c.plantilla === plantilla).at(-1)?.token;

async function cuentaVerificada(email = correoNuevo()) {
  await registrar(email);
  const nav = new Navegador();
  const r = await pedir(nav, verificarRuta.POST, '/api/v1/portal/verificar', { token: await ultimoToken(email, 'portal.verificar_email') });
  expect(r.estado).toBe(200);
  return { email, nav };
}

describe('cola de trabajos', () => {
  it('reintenta con espera creciente y un ErrorDefinitivo falla de una', async () => {
    const tipo = `prueba.${Date.now()}`;
    let veces = 0;
    const manejadores = {
      [tipo]: {
        ejecutar: async (c: unknown) => {
          veces++;
          if ((c as { definitivo?: boolean }).definitivo) throw new ErrorDefinitivo('dato inválido');
          throw new Error('servidor caído');
        },
        cargaFinal: () => ({ limpio: true }),
      },
    };
    const id = await encolar(pool(), { tipo, carga: { secreto: 'x' }, maxIntentos: 3 });
    const r = await procesarUno(manejadores);
    expect(r).toMatchObject({ id, resultado: 'reintento', error: 'servidor caído' });
    const [t] = await consulta<{ estado: string; espera: number; carga: unknown }>('SELECT estado, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(3), proximo_intento) AS espera, carga FROM trabajos WHERE id = ?', [id]);
    expect(t!.estado).toBe('pendiente');
    expect(t!.espera).toBeGreaterThan(20);
    // Mientras espera, no se toma.
    expect(await procesarUno(manejadores)).toBeNull();

    const id2 = await encolar(pool(), { tipo, carga: { definitivo: true } });
    expect(await procesarUno(manejadores)).toMatchObject({ id: id2, resultado: 'fallido' });
    const [t2] = await consulta<{ estado: string; carga: unknown }>('SELECT estado, carga FROM trabajos WHERE id = ?', [id2]);
    expect(t2!.estado).toBe('fallido');
    expect(JSON.stringify(t2!.carga)).toContain('limpio');
    expect(veces).toBe(2);
  });

  it('la misma clave no encola dos veces', async () => {
    const clave = `unico-${Date.now()}`;
    const a = await encolar(pool(), { tipo: 'prueba.clave', carga: {}, clave });
    const b = await encolar(pool(), { tipo: 'prueba.clave', carga: {}, clave });
    expect(b).toBe(a);
    await pool().query("UPDATE trabajos SET estado = 'cancelado' WHERE id = ?", [a]);
  });
});

describe('correo', () => {
  it('sin SMTP en desarrollo deja el .eml en la carpeta local y borra el enlace de la cola', async () => {
    const email = correoNuevo();
    await registrar(email);
    const antes = readdirSync(CARPETA).length;
    let r;
    do r = await procesarUno(MANEJADORES);
    while (r && r.resultado === 'hecho' && readdirSync(CARPETA).length === antes);
    expect(r?.resultado).toBe('hecho');
    const archivo = readdirSync(CARPETA).find((f) => f.endsWith('portal.verificar_email.eml'));
    expect(archivo).toBeDefined();
    expect(readFileSync(path.join(CARPETA, archivo!), 'utf8')).toContain(email);
    const [c] = await consulta<{ estado: string; asunto: string }>('SELECT estado, asunto FROM correos_enviados WHERE destinatario = ?', [email]);
    expect(c!.estado).toBe('enviado');
    // La carga que queda guardada ya no tiene el enlace con el token.
    const [t] = await consulta<{ carga: unknown }>(
      "SELECT carga FROM trabajos WHERE id = ?", [r!.id],
    );
    expect(JSON.stringify(t!.carga)).not.toContain('#t=');
  });
});

describe('cuentas del portal', () => {
  it('registro → no puede ingresar sin verificar → verifica con el enlace y queda con sesión', async () => {
    const email = correoNuevo();
    const r = await registrar(email, { email: email.toUpperCase(), aceptaComunicaciones: true });
    expect([r.estado, r.datos]).toEqual([202, { ok: true }]);
    const [c] = await consulta<{ id: number; email: string; password_hash: string; persona_id: number }>('SELECT id, email, password_hash, persona_id FROM cuentas_portal WHERE email = ?', [email]);
    expect(c!.password_hash).not.toContain(CLAVE);
    const consentimientos = await consulta<{ finalidad: string; otorgado: number }>('SELECT finalidad, otorgado FROM consentimientos WHERE persona_id = ? ORDER BY finalidad', [c!.persona_id]);
    expect(consentimientos.map((x) => [x.finalidad, !!x.otorgado])).toEqual([['comunicaciones_comerciales', true], ['tratamiento_datos', true]]);

    const sinVerificar = await ingresar(email);
    expect([sinVerificar.estado, sinVerificar.datos.error.codigo]).toEqual([403, 'email_sin_verificar']);
    // Con la contraseña mal no se dice si falta verificar.
    expect((await ingresar(email, 'otra-clave-mala')).datos.error.codigo).toBe('credenciales');

    const token = await ultimoToken(email, 'portal.verificar_email');
    expect((await correosPara(email))[0]!.enlace).toMatch(/^http:\/\/localhost:3000\/portal\/verificar#t=/);
    const nav = new Navegador();
    expect((await pedir(nav, verificarRuta.POST, '/api/v1/portal/verificar', { token })).estado).toBe(200);
    expect(nav.cookies.has('inm_portal')).toBe(true);
    expect((await yo(nav)).datos.cuenta).toMatchObject({ id: c!.id, email, nombre: 'Martina' });
    // El enlace es de un solo uso.
    const otra = await pedir(new Navegador(), verificarRuta.POST, '/api/v1/portal/verificar', { token });
    expect([otra.estado, otra.datos.error.codigo]).toEqual([400, 'enlace_invalido']);
    expect((await ingresar(email)).estado).toBe(200);
  });

  it('registrarse con un correo que ya tiene cuenta responde igual y avisa por correo', async () => {
    const { email } = await cuentaVerificada();
    const r = await registrar(email, { nombre: 'Intruso' });
    expect([r.estado, r.datos]).toEqual([202, { ok: true }]);
    expect((await consulta('SELECT id FROM cuentas_portal WHERE email = ?', [email])).length).toBe(1);
    expect((await correosPara(email)).at(-1)).toMatchObject({ plantilla: 'portal.cuenta_existente', enlace: 'http://localhost:3000/portal/recuperar' });
  });

  it('valida los datos del registro', async () => {
    expect((await registrar(correoNuevo(), { aceptaPolitica: false })).estado).toBe(400);
    expect((await registrar(correoNuevo(), { clave: 'corta' })).datos.error.campos[0].campo).toBe('clave');
    expect((await registrar('no-es-correo')).estado).toBe(400);
    expect((await registrar(correoNuevo(), { rol: 'admin' })).estado).toBe(400);
  });

  it('reenviar la verificación respeta el tiempo mínimo y no revela cuentas', async () => {
    const email = correoNuevo();
    await registrar(email);
    expect((await pedir(new Navegador(), reenviarRuta.POST, '/api/v1/portal/reenviar', { email })).estado).toBe(202);
    expect((await correosPara(email)).length).toBe(1); // recién mandado: no manda otro
    await pool().query('UPDATE enlaces_acceso e JOIN cuentas_portal c ON c.id = e.cuenta_id SET e.creado_en = e.creado_en - INTERVAL 2 MINUTE WHERE c.email = ?', [email]);
    const viejo = await ultimoToken(email, 'portal.verificar_email');
    await pedir(new Navegador(), reenviarRuta.POST, '/api/v1/portal/reenviar', { email });
    expect((await correosPara(email)).length).toBe(2);
    // El enlace nuevo invalida el anterior.
    expect((await pedir(new Navegador(), verificarRuta.POST, '/api/v1/portal/verificar', { token: viejo })).estado).toBe(400);
    const r = await pedir(new Navegador(), reenviarRuta.POST, '/api/v1/portal/reenviar', { email: correoNuevo() });
    expect([r.estado, r.datos]).toEqual([202, { ok: true }]);
  });

  it('un enlace vencido no sirve', async () => {
    const email = correoNuevo();
    await registrar(email);
    await pool().query("UPDATE enlaces_acceso e JOIN cuentas_portal c ON c.id = e.cuenta_id SET e.expira_en = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE c.email = ?", [email]);
    const r = await pedir(new Navegador(), verificarRuta.POST, '/api/v1/portal/verificar', { token: await ultimoToken(email, 'portal.verificar_email') });
    expect(r.datos.error.codigo).toBe('enlace_invalido');
  });

  it('ingreso: correo desconocido y contraseña mala dan el mismo error; 5 fallos bloquean', async () => {
    const { email } = await cuentaVerificada();
    const desconocido = await ingresar(correoNuevo());
    const mala = await ingresar(email, 'contraseña-mala');
    expect([desconocido.estado, desconocido.datos]).toEqual([mala.estado, mala.datos]);
    for (let i = 0; i < 3; i++) await ingresar(email, 'contraseña-mala');
    expect((await ingresar(email, 'contraseña-mala')).estado).toBe(423);
    // Bloqueada: ni con la contraseña correcta.
    expect((await ingresar(email)).datos.error.codigo).toBe('bloqueada');
  });

  it('recuperar la contraseña cierra las otras sesiones y deja ingresar con la nueva', async () => {
    const { email, nav: vieja } = await cuentaVerificada();
    expect((await yo(vieja)).estado).toBe(200);
    expect((await pedir(new Navegador(), recuperarRuta.POST, '/api/v1/portal/recuperar', { email })).estado).toBe(202);
    const token = await ultimoToken(email, 'portal.recuperar_clave');
    expect((await correosPara(email)).at(-1)!.enlace).toContain('/portal/recuperar/nueva#t=');
    const nav = new Navegador();
    expect((await pedir(nav, confirmarRuta.POST, '/api/v1/portal/recuperar/confirmar', { token, clave: 'otra-clave-nueva' })).estado).toBe(200);
    expect((await yo(nav)).estado).toBe(200);
    expect((await yo(vieja)).estado).toBe(401);
    expect((await ingresar(email)).estado).toBe(401);
    expect((await ingresar(email, 'otra-clave-nueva')).estado).toBe(200);
    expect((await pedir(new Navegador(), confirmarRuta.POST, '/api/v1/portal/recuperar/confirmar', { token, clave: 'otra-clave-mas' })).estado).toBe(400);
    // Pedir recuperación de un correo sin cuenta responde lo mismo.
    const r = await pedir(new Navegador(), recuperarRuta.POST, '/api/v1/portal/recuperar', { email: correoNuevo() });
    expect([r.estado, r.datos]).toEqual([202, { ok: true }]);
  });

  it('salir cierra la sesión del portal', async () => {
    const { nav } = await cuentaVerificada();
    const token = nav.cookies.get('inm_portal')!;
    expect((await pedir(nav, salirRuta.POST, '/api/v1/portal/salir')).estado).toBe(200);
    nav.cookies.set('inm_portal', token); // aunque alguien se haya guardado la cookie
    expect((await yo(nav)).estado).toBe(401);
  });

  it('la sesión del portal y la del backoffice no se mezclan', async () => {
    const { nav } = await cuentaVerificada();
    expect((await nav.pedir(yoBackoffice.GET as H, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(401);
    const equipo = await sesionCon('admin');
    expect((await yo(equipo.nav)).estado).toBe(401);
  });

  it('rechaza pedidos de otro origen', async () => {
    const r = await new Navegador().pedir(registroRuta.POST as H, '/api/v1/portal/registro', { cuerpo: {}, cabeceras: { origin: 'https://otro-sitio.com' } });
    expect(r.estado).toBe(403);
  });
});
