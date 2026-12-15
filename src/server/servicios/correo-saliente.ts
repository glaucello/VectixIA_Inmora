import 'server-only';
import { explicarErrorSmtp, type SmtpConfig } from '@/dominio/correos';
import { config } from '../config';
import { correoConMarca } from '../correo-marca';
import { pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/correos';
import { cifrar } from '../seguridad/cifrado';
import { exigir } from './acceso';
import { transporteSmtp } from './correo';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';
import { temaDelSitio } from './tema';

// Integraciones → Correo saliente: el servidor SMTP con el que el worker manda todos los correos.
// La contraseña se guarda cifrada (AES-256-GCM, misma clave que el MFA) y nunca vuelve al navegador.

const aConfig = (s: repo.SmtpEstado): SmtpConfig => ({
  servidor: s.servidor,
  puerto: s.puerto,
  seguro: !!s.seguro,
  usuario: s.usuario,
  tieneClave: !!s.clave?.length,
  remitenteEmail: s.remitente_email,
  remitenteNombre: s.remitente_nombre,
  ultimoEstado: s.ultimo_estado,
  ultimoResultado: s.ultimo_resultado,
  ultimoIntento: s.ultimo_intento ? s.ultimo_intento.toISOString() : null,
});

export async function obtenerSmtp(u: Usuario): Promise<SmtpConfig> {
  exigir(u, 'integraciones.gestionar');
  return aConfig(await repo.smtpConEstado(pool()));
}

export async function configurarSmtp(
  u: Usuario,
  d: { servidor: string | null; puerto: number; seguro: boolean; usuario: string | null; clave?: string; remitenteEmail: string | null; remitenteNombre: string | null },
  ip: string | null,
): Promise<SmtpConfig> {
  exigir(u, 'integraciones.gestionar');
  const db = pool();
  await repo.guardarSmtp(db, {
    ...d,
    // Sin servidor no queda usuario ni contraseña guardados.
    usuario: d.servidor ? d.usuario : null,
    clave: !d.servidor ? null : d.clave === undefined ? undefined : cifrar(d.clave, config().MFA_ENCRYPTION_KEY),
  });
  await auditoria.registrar(db, { usuarioId: u.id, accion: 'integraciones.smtp_configurado', detalle: { servidor: d.servidor, puerto: d.puerto, claveCambiada: d.clave !== undefined }, ip });
  return aConfig(await repo.smtpConEstado(db));
}

const detalleError = (e: unknown) => explicarErrorSmtp((e ?? {}) as Parameters<typeof explicarErrorSmtp>[0]).slice(0, 240);

async function listo(): Promise<repo.SmtpEstado> {
  const s = await repo.smtpConEstado(pool());
  if (!s.servidor || !s.remitente_email) throw new ErrorApp(409, 'smtp_incompleto', 'Primero guardá el servidor y el correo remitente.');
  return s;
}

/** "Probar conexión": se conecta y se autentica, sin mandar nada. */
export async function probarSmtp(u: Usuario, ip: string | null): Promise<{ ok: boolean; detalle: string }> {
  exigir(u, 'integraciones.gestionar');
  const s = await listo();
  let r: { ok: boolean; detalle: string };
  try {
    await transporteSmtp(s).verify();
    r = { ok: true, detalle: 'Conexión y autenticación correctas.' };
  } catch (e) {
    r = { ok: false, detalle: detalleError(e) };
  }
  await repo.registrarResultadoSmtp(pool(), r.ok, r.detalle);
  await auditoria.registrar(pool(), { usuarioId: u.id, accion: 'integraciones.smtp_probado', detalle: { ok: r.ok }, ip });
  return r;
}

/** Manda un correo de prueba con la marca aplicada, en el momento (no por la cola). */
export async function enviarPruebaSmtp(u: Usuario, para: string, ip: string | null): Promise<{ ok: boolean; detalle: string }> {
  exigir(u, 'integraciones.gestionar');
  const s = await listo();
  const tema = await temaDelSitio();
  const armado = await correoConMarca(tema, {
    mensaje: `Hola:\n\nEste es un correo de prueba de ${tema.nombreComercial}. Si lo estás leyendo, el correo saliente funciona: las confirmaciones, avisos y recordatorios van a salir por este servidor.`,
    boton: null,
  });
  let r: { ok: boolean; detalle: string };
  try {
    await transporteSmtp(s).sendMail({
      from: { name: s.remitente_nombre || tema.nombreComercial, address: s.remitente_email! },
      to: para,
      subject: `Correo de prueba de ${tema.nombreComercial}`,
      text: armado.texto,
      html: armado.html,
      attachments: armado.adjuntos,
    });
    r = { ok: true, detalle: `Correo de prueba enviado a ${para}.` };
  } catch (e) {
    r = { ok: false, detalle: detalleError(e) };
  }
  await repo.registrarResultadoSmtp(pool(), r.ok, r.detalle);
  await auditoria.registrar(pool(), { usuarioId: u.id, accion: 'integraciones.smtp_prueba', detalle: { ok: r.ok }, ip });
  return r;
}
