import 'server-only';
import { cuandoLargo } from '@/dominio/agenda';
import { config } from '../config';
import { enTransaccion } from '../db';
import * as auditoria from '../repos/auditoria';
import * as enlaces from '../repos/enlaces-clave';
import * as sesiones from '../repos/sesiones';
import * as usuarios from '../repos/usuarios';
import type { Ejecutor } from '../repos/tipos';
import { hashToken, nuevoTokenOpaco } from '../seguridad/azar';
import { hashearClave } from '../seguridad/password';
import { validarClaveNueva, type Contexto } from './auth';
import { encolarCorreo } from './correo';
import { ErrorApp } from './errores';

// "Olvidé mi contraseña" del panel del equipo. Reglas, como en el portal:
// - Pedir responde siempre lo mismo: no revela si un correo es de alguien del equipo.
// - El enlace sirve una vez, vence en 60 minutos y uno nuevo invalida los anteriores. El token viaja
//   en el fragmento (#t=…), así no queda en registros de servidores ni en el Referer.
// - Cambiar la contraseña NO saltea el segundo factor ni abre sesión: hay que ingresar con el código
//   de la app. Se cierran todas las sesiones y se avisa por correo.
// - La cuenta de soporte de VectixIA no se recupera por acá.

export const MINUTOS_ENLACE_CLAVE = 60;
const SEGUNDOS_ENTRE_CORREOS = 60;

const hash = (t: string) => hashToken(t, config().JWT_REFRESH_SECRET);
const enlaceMal = () => new ErrorApp(400, 'enlace_invalido', 'El enlace venció o ya se usó. Pedí uno nuevo.');

function enlace(token: string): string {
  const base = config().APP_URL;
  if (!base) throw new Error('Falta APP_URL para armar los enlaces de los correos.');
  return `${base.replace(/\/$/, '')}/login/recuperar/nueva#t=${token}`;
}

/**
 * Manda el enlace si el correo es de alguien activo del equipo. Se usa también desde la recuperación
 * del portal, cuando el correo no tiene cuenta de cliente pero sí usuario del equipo.
 * Devuelve true si el correo es del equipo (se haya mandado o no, por la espera entre correos).
 */
export async function pedirRecuperacionEquipo(ex: Ejecutor, email: string, ip: string | null): Promise<boolean> {
  const u = await usuarios.buscarPorEmail(ex, email.trim().toLowerCase());
  if (!u || !u.activo || u.es_soporte) return false;
  const s = await enlaces.segundosDesdeUltimo(ex, u.id);
  if (s !== null && s < SEGUNDOS_ENTRE_CORREOS) return true;
  const token = nuevoTokenOpaco();
  await enlaces.crear(ex, { usuarioId: u.id, tokenHash: hash(token), minutos: MINUTOS_ENLACE_CLAVE, ip });
  await encolarCorreo(ex, {
    plantilla: 'equipo.recuperar_clave',
    destinatario: u.email,
    usuarioDestinoId: u.id,
    entidad: 'usuario',
    entidadId: u.id,
    variables: { nombre: u.nombre, enlace: enlace(token), minutos: String(MINUTOS_ENLACE_CLAVE) },
  });
  await auditoria.registrar(ex, { usuarioId: null, accion: 'clave_recuperacion_pedida', entidad: 'usuario', entidadId: u.id, ip });
  return true;
}

export async function pedirRecuperacion(email: string, ctx: Contexto): Promise<void> {
  await enTransaccion((cx) => pedirRecuperacionEquipo(cx, email, ctx.ip));
}

/** Elige la contraseña nueva con el enlace. No abre sesión: después se ingresa con el segundo factor. */
export async function confirmarRecuperacion(token: string, nueva: string, ctx: Contexto): Promise<void> {
  if (!token || token.length > 100) throw enlaceMal();
  validarClaveNueva(nueva);
  const passwordHash = await hashearClave(nueva);
  await enTransaccion(async (cx) => {
    const id = await enlaces.consumir(cx, hash(token));
    if (!id) throw enlaceMal();
    const u = await usuarios.buscarPorId(cx, id, true);
    if (!u || !u.activo || u.es_soporte) throw enlaceMal();
    // También quita el bloqueo por intentos fallidos y la marca de contraseña temporal.
    await usuarios.cambiarClave(cx, id, passwordHash, false);
    await sesiones.revocarSesionesDeUsuario(cx, id, 'clave_recuperada');
    await auditoria.registrar(cx, { usuarioId: id, accion: 'clave_recuperada', entidad: 'usuario', entidadId: id, ip: ctx.ip });
    await encolarCorreo(cx, {
      plantilla: 'equipo.clave_cambiada',
      destinatario: u.email,
      usuarioDestinoId: id,
      entidad: 'usuario',
      entidadId: id,
      variables: { nombre: u.nombre, cuando: cuandoLargo(new Date()) },
    });
  });
}
