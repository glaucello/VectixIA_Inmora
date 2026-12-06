import 'server-only';
import QRCode from 'qrcode';
import { config } from '../config';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as recuperacion from '../repos/recuperacion';
import * as sesiones from '../repos/sesiones';
import * as usuarios from '../repos/usuarios';
import { hashToken, normalizarCodigoRecuperacion, nuevoCodigoRecuperacion, nuevoTokenOpaco } from '../seguridad/azar';
import { cifrar, descifrar } from '../seguridad/cifrado';
import { MIN_LARGO_CLAVE, hashearClave, obtenerHashSenuelo, verificarClave } from '../seguridad/password';
import {
  DURACION_REFRESH_S,
  DURACION_SESION_MAX_S,
  firmarAcceso,
  firmarMfa,
  verificarMfa,
} from '../seguridad/tokens';
import { generarSecreto, uriOtpauth, verificarCodigo } from '../seguridad/totp';
import { ErrorApp } from './errores';

export const MAX_INTENTOS = 5;
export const MINUTOS_BLOQUEO = 15;
export const CANTIDAD_CODIGOS_RECUPERACION = 10;

/** Mensaje único de login: no revela si falló el correo, la clave o si la cuenta está bloqueada (PLAN.md 4.6). */
export const MENSAJE_LOGIN =
  'No pudimos iniciar sesión. Revisá el correo y la contraseña. Después de varios intentos fallidos, el acceso se bloquea 15 minutos.';
export const MENSAJE_CODIGO = 'El código no es válido o ya se usó. Probá con el código nuevo de tu app.';
export const MENSAJE_PASO_VENCIDO = 'Pasaron más de 5 minutos. Volvé a ingresar tu correo y contraseña.';

export interface Contexto {
  ip: string | null;
  agente: string | null;
}

export interface TokensSesion {
  acceso: string;
  refresh: string;
}

const normalizarEmail = (e: string) => e.trim().toLowerCase();
const bloqueado = (u: usuarios.UsuarioFila) => !!u.bloqueado_hasta && u.bloqueado_hasta.getTime() > Date.now();

// ---------- Paso 1: correo y contraseña ----------

export type ResultadoLogin = { siguiente: 'cambiar-clave' | 'mfa' | 'alta-mfa'; tokenMfa: string };

export async function iniciarSesion(email: string, clave: string, ctx: Contexto): Promise<ResultadoLogin> {
  const c = config();
  const db = pool();
  const u = await usuarios.buscarPorEmail(db, normalizarEmail(email));

  if (!u || !u.activo || bloqueado(u)) {
    // Se verifica igual contra un hash para que el tiempo de respuesta no delate el motivo.
    await verificarClave(u?.password_hash ?? (await obtenerHashSenuelo()), clave);
    await auditoria.registrar(db, {
      usuarioId: u?.id ?? null,
      accion: 'login_rechazado',
      detalle: { motivo: !u ? 'correo_desconocido' : !u.activo ? 'inactivo' : 'bloqueado' },
      ip: ctx.ip,
    });
    throw new ErrorApp(401, 'credenciales', MENSAJE_LOGIN);
  }

  await usuarios.limpiarBloqueoVencido(db, u.id);
  if (!(await verificarClave(u.password_hash, clave))) {
    const quedoBloqueado = await usuarios.registrarFallo(db, u.id, MAX_INTENTOS, MINUTOS_BLOQUEO);
    await auditoria.registrar(db, {
      usuarioId: u.id,
      accion: quedoBloqueado ? 'cuenta_bloqueada' : 'login_fallido',
      ip: ctx.ip,
    });
    throw new ErrorApp(401, 'credenciales', MENSAJE_LOGIN);
  }

  // La clave fue correcta, pero el contador de intentos NO se reinicia hasta superar el segundo factor:
  // así nadie puede probar códigos TOTP sin límite conociendo solo la clave.
  return {
    // Con contraseña temporal (invitación o restablecimiento), primero elige la suya (PLAN.md 4.20).
    siguiente: u.debe_cambiar_clave ? 'cambiar-clave' : u.mfa_activo ? 'mfa' : 'alta-mfa',
    tokenMfa: await firmarMfa(u.id, c.JWT_REFRESH_SECRET),
  };
}

/** Paso intermedio del login: reemplaza la contraseña temporal por una propia. */
export async function elegirClave(tokenMfa: string | undefined, nueva: string, ctx: Contexto): Promise<{ siguiente: 'mfa' | 'alta-mfa' }> {
  const u = await usuarioDelPasoMfa(tokenMfa, true);
  if (!u.debe_cambiar_clave) throw new ErrorApp(409, 'sin_cambio', 'Tu contraseña ya está elegida.');
  validarClaveNueva(nueva);
  if (await verificarClave(u.password_hash, nueva)) throw new ErrorApp(400, 'clave_repetida', 'Elegí una contraseña distinta de la temporal.');
  const db = pool();
  await usuarios.cambiarClave(db, u.id, await hashearClave(nueva), false);
  await auditoria.registrar(db, { usuarioId: u.id, accion: 'clave_elegida', ip: ctx.ip });
  return { siguiente: u.mfa_activo ? 'mfa' : 'alta-mfa' };
}

export function validarClaveNueva(clave: string) {
  if (clave.length < MIN_LARGO_CLAVE) throw new ErrorApp(400, 'clave_corta', `La contraseña debe tener al menos ${MIN_LARGO_CLAVE} caracteres.`);
  if (clave.length > 200) throw new ErrorApp(400, 'clave_larga', 'La contraseña es demasiado larga.');
}

async function usuarioDelPasoMfa(tokenMfa: string | undefined, permitirClaveTemporal = false): Promise<usuarios.UsuarioFila> {
  const id = tokenMfa ? await verificarMfa(tokenMfa, config().JWT_REFRESH_SECRET) : null;
  const u = id ? await usuarios.buscarPorId(pool(), id) : null;
  if (!u || !u.activo) throw new ErrorApp(401, 'paso_vencido', MENSAJE_PASO_VENCIDO);
  if (bloqueado(u)) throw new ErrorApp(423, 'bloqueado', `Demasiados intentos. Probá de nuevo en ${MINUTOS_BLOQUEO} minutos.`);
  // Con la contraseña temporal no se puede saltear el paso de elegir la propia.
  if (u.debe_cambiar_clave && !permitirClaveTemporal) throw new ErrorApp(409, 'cambiar_clave', 'Primero elegí tu contraseña.');
  return u;
}

async function falloSegundoFactor(u: usuarios.UsuarioFila, ctx: Contexto, accion: string): Promise<never> {
  const db = pool();
  const quedoBloqueado = await usuarios.registrarFallo(db, u.id, MAX_INTENTOS, MINUTOS_BLOQUEO);
  await auditoria.registrar(db, { usuarioId: u.id, accion: quedoBloqueado ? 'cuenta_bloqueada' : accion, ip: ctx.ip });
  if (quedoBloqueado) {
    throw new ErrorApp(423, 'bloqueado', `Demasiados intentos. Probá de nuevo en ${MINUTOS_BLOQUEO} minutos.`);
  }
  throw new ErrorApp(401, 'codigo', MENSAJE_CODIGO);
}

async function abrirSesion(
  cx: Parameters<typeof sesiones.crearSesion>[0],
  u: { id: number },
  ctx: Contexto,
): Promise<TokensSesion> {
  const c = config();
  const ahora = Date.now();
  const sesionId = await sesiones.crearSesion(cx, {
    usuarioId: u.id,
    expiraEn: new Date(ahora + DURACION_SESION_MAX_S * 1000),
    ip: ctx.ip,
    agente: ctx.agente,
  });
  const refresh = nuevoTokenOpaco();
  await sesiones.crearRefresh(cx, sesionId, hashToken(refresh, c.JWT_REFRESH_SECRET), new Date(ahora + DURACION_REFRESH_S * 1000));
  await usuarios.registrarAccesoExitoso(cx, u.id);
  await auditoria.registrar(cx, { usuarioId: u.id, accion: 'login', detalle: { sesionId }, ip: ctx.ip });
  return { acceso: await firmarAcceso({ usuarioId: u.id, sesionId }, c.JWT_ACCESS_SECRET), refresh };
}

// ---------- Paso 2: segundo factor (TOTP o código de recuperación) ----------

export async function verificarSegundoFactor(
  tokenMfa: string | undefined,
  datos: { codigo?: string; codigoRecuperacion?: string },
  ctx: Contexto,
): Promise<TokensSesion> {
  const c = config();
  const u = await usuarioDelPasoMfa(tokenMfa);
  if (!u.mfa_activo || !u.mfa_secreto) throw new ErrorApp(409, 'mfa_sin_alta', 'Primero tenés que configurar la verificación en dos pasos.');

  // El código se consume con un UPDATE atómico fuera de la transacción de la sesión:
  // así el registro de un fallo (otra conexión) nunca espera un bloqueo de fila propio.
  if (datos.codigoRecuperacion) {
    const hash = hashToken(normalizarCodigoRecuperacion(datos.codigoRecuperacion), c.JWT_REFRESH_SECRET);
    if (!(await recuperacion.usarCodigo(pool(), u.id, hash))) return falloSegundoFactor(u, ctx, 'recuperacion_fallida');
    await auditoria.registrar(pool(), { usuarioId: u.id, accion: 'codigo_recuperacion_usado', ip: ctx.ip });
  } else {
    const secreto = descifrar(u.mfa_secreto, c.MFA_ENCRYPTION_KEY);
    const paso = verificarCodigo(secreto, (datos.codigo ?? '').trim());
    if (paso === null) return falloSegundoFactor(u, ctx, 'mfa_fallido');
    // Un código TOTP sirve una sola vez, aunque siga dentro de su ventana de 30 s.
    if (!(await usuarios.consumirPasoTotp(pool(), u.id, paso))) return falloSegundoFactor(u, ctx, 'mfa_repetido');
  }

  return enTransaccion((cx) => abrirSesion(cx, u, ctx));
}

// ---------- Alta del segundo factor (primer ingreso) ----------

export interface DatosAltaMfa {
  secreto: string;
  uri: string;
  qrSvg: string;
  email: string;
}

export async function iniciarAltaMfa(tokenMfa: string | undefined): Promise<DatosAltaMfa> {
  const c = config();
  const u = await usuarioDelPasoMfa(tokenMfa);
  if (u.mfa_activo) throw new ErrorApp(409, 'mfa_ya_activo', 'La verificación en dos pasos ya está configurada.');
  const secreto = generarSecreto();
  await usuarios.guardarSecretoPendiente(pool(), u.id, cifrar(secreto, c.MFA_ENCRYPTION_KEY));
  const uri = uriOtpauth(secreto, u.email);
  const qrSvg = await QRCode.toString(uri, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    color: { dark: '#142B4A', light: '#FFFFFF' },
  });
  return { secreto, uri, qrSvg, email: u.email };
}

export async function confirmarAltaMfa(
  tokenMfa: string | undefined,
  codigo: string,
  ctx: Contexto,
): Promise<TokensSesion & { codigosRecuperacion: string[] }> {
  const c = config();
  const u = await usuarioDelPasoMfa(tokenMfa);
  if (u.mfa_activo) throw new ErrorApp(409, 'mfa_ya_activo', 'La verificación en dos pasos ya está configurada.');
  if (!u.mfa_secreto_pendiente) throw new ErrorApp(409, 'mfa_sin_alta', 'Volvé a empezar la configuración.');

  const secreto = descifrar(u.mfa_secreto_pendiente, c.MFA_ENCRYPTION_KEY);
  const paso = verificarCodigo(secreto, codigo.trim());
  if (paso === null) return falloSegundoFactor(u, ctx, 'mfa_alta_fallida');

  const codigos = Array.from({ length: CANTIDAD_CODIGOS_RECUPERACION }, nuevoCodigoRecuperacion);
  return enTransaccion(async (cx) => {
    await usuarios.activarMfa(cx, u.id, cifrar(secreto, c.MFA_ENCRYPTION_KEY), paso);
    await recuperacion.reemplazarCodigos(cx, u.id, codigos.map((x) => hashToken(x, c.JWT_REFRESH_SECRET)));
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'mfa_activado', ip: ctx.ip });
    const tokens = await abrirSesion(cx, u, ctx);
    return { ...tokens, codigosRecuperacion: codigos };
  });
}

// ---------- Renovación y cierre ----------

/** Si el mismo refresh llega dos veces en este lapso (dos pestañas a la vez), no se considera robo. */
const GRACIA_REUSO_MS = 10_000;

export async function renovarSesion(refresh: string | undefined, ctx: Contexto): Promise<TokensSesion | null> {
  if (!refresh) return null;
  const c = config();
  return enTransaccion(async (cx) => {
    const r = await sesiones.buscarRefreshParaRotar(cx, hashToken(refresh, c.JWT_REFRESH_SECRET));
    if (!r) return null;
    const ahora = Date.now();

    if (r.usado_en) {
      if (ahora - r.usado_en.getTime() > GRACIA_REUSO_MS && !r.revocada_en) {
        // Un refresh ya usado volvió a aparecer: posible robo. Se revoca toda la sesión (PLAN-PRUEBAS 2.2).
        await sesiones.revocarSesion(cx, r.sesion_id, 'refresh_reutilizado');
        await auditoria.registrar(cx, { usuarioId: r.usuario_id, accion: 'refresh_reutilizado', detalle: { sesionId: r.sesion_id }, ip: ctx.ip });
      }
      return null;
    }
    if (r.revocada_en || !r.usuario_activo || r.sesion_expira.getTime() <= ahora || r.refresh_expira.getTime() <= ahora) {
      return null;
    }

    await sesiones.marcarRefreshUsado(cx, r.refresh_id);
    const nuevo = nuevoTokenOpaco();
    const expira = Math.min(ahora + DURACION_REFRESH_S * 1000, r.sesion_expira.getTime());
    await sesiones.crearRefresh(cx, r.sesion_id, hashToken(nuevo, c.JWT_REFRESH_SECRET), new Date(expira));
    await sesiones.tocarSesion(cx, r.sesion_id);
    const acceso = await firmarAcceso({ usuarioId: r.usuario_id, sesionId: r.sesion_id }, c.JWT_ACCESS_SECRET);
    return { acceso, refresh: nuevo };
  });
}

export async function cerrarSesion(sesionId: number | null, refresh: string | undefined, ctx: Contexto): Promise<void> {
  const c = config();
  await enTransaccion(async (cx) => {
    let id = sesionId;
    let usuarioId: number | null = null;
    if (refresh) {
      const r = await sesiones.buscarRefreshParaRotar(cx, hashToken(refresh, c.JWT_REFRESH_SECRET));
      if (r) {
        id ??= r.sesion_id;
        usuarioId = r.usuario_id;
      }
    }
    if (id) {
      await sesiones.revocarSesion(cx, id, 'cierre');
      await auditoria.registrar(cx, { usuarioId, accion: 'logout', detalle: { sesionId: id }, ip: ctx.ip });
    }
  });
}

// ---------- Alta de usuarios (script del primer admin; la pantalla de usuarios llega después) ----------

/** Crea una persona del backoffice con sus roles (claves de la tabla roles, p. ej. 'admin'). */
export async function crearUsuario(d: { email: string; nombre: string; roles: string[]; clave: string }): Promise<number> {
  if (d.clave.length < MIN_LARGO_CLAVE) {
    throw new ErrorApp(400, 'clave_corta', `La contraseña debe tener al menos ${MIN_LARGO_CLAVE} caracteres.`);
  }
  const db = pool();
  const email = normalizarEmail(d.email);
  if (await usuarios.buscarPorEmail(db, email)) throw new ErrorApp(409, 'email_existente', 'Ya existe un usuario con ese correo.');
  if (!d.roles.length) throw new ErrorApp(400, 'sin_rol', 'Indicá al menos un rol.');
  const passwordHash = await hashearClave(d.clave);
  return enTransaccion(async (cx) => {
    const id = await usuarios.crear(cx, { email, nombre: d.nombre.trim(), passwordHash });
    if ((await usuarios.asignarRoles(cx, id, d.roles)) !== new Set(d.roles).size) {
      throw new ErrorApp(400, 'rol_desconocido', `Algún rol no existe: ${d.roles.join(', ')}.`);
    }
    await auditoria.registrar(cx, { usuarioId: id, accion: 'usuario_creado', detalle: { roles: d.roles } });
    return id;
  });
}

/** "Mi cuenta": cambiar la propia contraseña. Cierra las demás sesiones abiertas. */
export async function cambiarClavePropia(u: { id: number; sesionId: number }, actual: string, nueva: string, ctx: Contexto): Promise<void> {
  const db = pool();
  const fila = await usuarios.buscarPorId(db, u.id);
  if (!fila) throw new ErrorApp(401, 'no_autenticado', 'Tu sesión venció.');
  if (!(await verificarClave(fila.password_hash, actual))) throw new ErrorApp(400, 'clave_actual', 'La contraseña actual no es correcta.');
  validarClaveNueva(nueva);
  if (actual === nueva) throw new ErrorApp(400, 'clave_repetida', 'La contraseña nueva tiene que ser distinta de la actual.');
  await enTransaccion(async (cx) => {
    await usuarios.cambiarClave(cx, u.id, await hashearClave(nueva), false);
    await cx.query(
      "UPDATE sesiones SET revocada_en = UTC_TIMESTAMP(3), motivo_revocacion = 'cambio_clave' WHERE usuario_id = ? AND id <> ? AND revocada_en IS NULL",
      [u.id, u.sesionId],
    );
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'clave_cambiada', ip: ctx.ip });
  });
}
