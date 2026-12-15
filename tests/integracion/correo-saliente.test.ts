// Integraciones → correo saliente (SMTP): la contraseña se guarda cifrada y nunca vuelve al navegador.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as smtpRuta from '@/app/api/v1/integraciones/smtp/route';
import * as probarRuta from '@/app/api/v1/integraciones/smtp/probar/route';
import * as pruebaRuta from '@/app/api/v1/integraciones/smtp/prueba/route';
import { config } from '@/server/config';
import { descifrar } from '@/server/seguridad/cifrado';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;

const limpiar = () =>
  consulta("UPDATE configuracion_smtp SET servidor = NULL, puerto = 587, seguro = 0, usuario = NULL, clave = NULL, remitente_email = NULL, remitente_nombre = NULL, ultimo_estado = 'sin_probar', ultimo_resultado = NULL, ultimo_intento = NULL WHERE id = 1");

beforeAll(async () => {
  await limpiar();
  [admin, agente] = [await sesionCon('admin'), await sesionCon('agente')];
});
afterAll(limpiar);

// Puerto 1 en la propia PC: nadie escucha, así la prueba de conexión falla rápido y sin salir a internet.
const datos = { servidor: '127.0.0.1', puerto: 1, seguro: false, usuario: 'envios@ejemplo.com', clave: 'secreto-de-prueba', remitenteEmail: 'Envios@Ejemplo.com', remitenteNombre: 'Inmobiliaria de prueba' };
const guardar = (s: Sesion, cuerpo: unknown) => s.nav.pedir(smtpRuta.PUT, '/api/v1/integraciones/smtp', { metodo: 'PUT', cuerpo });
const claveGuardada = async () => {
  const [f] = await consulta<{ clave: Buffer | null }>('SELECT clave FROM configuracion_smtp WHERE id = 1');
  return f!.clave ? descifrar(f!.clave, config().MFA_ENCRYPTION_KEY) : null;
};

describe('correo saliente', () => {
  it('solo lo ve y lo cambia quien gestiona integraciones', async () => {
    expect((await agente.nav.pedir(smtpRuta.GET, '/api/v1/integraciones/smtp')).estado).toBe(403);
    expect((await guardar(agente, datos)).estado).toBe(403);
    expect((await agente.nav.pedir(probarRuta.POST, '/api/v1/integraciones/smtp/probar')).estado).toBe(403);
  });

  it('con servidor exige el correo remitente', async () => {
    const r = await guardar(admin, { ...datos, remitenteEmail: '' });
    expect(r.estado).toBe(400);
    expect(JSON.stringify(r.datos)).toContain('remitenteEmail');
  });

  it('guarda la contraseña cifrada, no la devuelve y la conserva si no se manda', async () => {
    const r = await guardar(admin, datos);
    expect(r.estado).toBe(200);
    expect(r.datos.smtp).toMatchObject({ servidor: '127.0.0.1', remitenteEmail: 'envios@ejemplo.com', tieneClave: true, ultimoEstado: 'sin_probar' });
    expect(JSON.stringify(r.datos)).not.toContain('secreto-de-prueba');
    expect(await claveGuardada()).toBe('secreto-de-prueba');

    const { clave: _c, ...sinClave } = datos;
    expect((await guardar(admin, { ...sinClave, clave: '', remitenteNombre: 'Otro nombre' })).estado).toBe(200);
    expect(await claveGuardada()).toBe('secreto-de-prueba');

    const g = await admin.nav.pedir(smtpRuta.GET, '/api/v1/integraciones/smtp');
    expect(g.datos.smtp).toMatchObject({ remitenteNombre: 'Otro nombre', tieneClave: true });
    expect(JSON.stringify(g.datos)).not.toContain('secreto');
    const [a] = await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM auditoria WHERE accion = 'integraciones.smtp_configurado' AND usuario_id = ?", [admin.id]);
    expect(Number(a!.n)).toBe(2);
  });

  it('la prueba de conexión y el correo de prueba informan el error y lo dejan registrado', async () => {
    const p = await admin.nav.pedir(probarRuta.POST, '/api/v1/integraciones/smtp/probar');
    expect(p.estado).toBe(200);
    expect(p.datos.ok).toBe(false);
    const e = await admin.nav.pedir(pruebaRuta.POST, '/api/v1/integraciones/smtp/prueba', { cuerpo: { para: 'Yo@Ejemplo.com' } });
    expect(e.datos.ok).toBe(false);
    const [f] = await consulta<{ ultimo_estado: string; ultimo_resultado: string }>('SELECT ultimo_estado, ultimo_resultado FROM configuracion_smtp WHERE id = 1');
    expect(f!.ultimo_estado).toBe('error');
    expect(f!.ultimo_resultado).toMatch(/^El servidor no acepta conexiones en ese puerto.*ECONNREFUSED/);
    expect((await admin.nav.pedir(pruebaRuta.POST, '/api/v1/integraciones/smtp/prueba', { cuerpo: { para: 'no es correo' } })).estado).toBe(400);
  });

  it('sin servidor no deja probar y borra usuario y contraseña', async () => {
    expect((await guardar(admin, { ...datos, servidor: '' })).estado).toBe(200);
    expect(await claveGuardada()).toBeNull();
    expect((await admin.nav.pedir(probarRuta.POST, '/api/v1/integraciones/smtp/probar')).estado).toBe(409);
  });
});
