import 'server-only';
import { config } from '../config';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/portal';
import * as usuarios from '../repos/usuarios';
import type { Ejecutor } from '../repos/tipos';
import { hashToken, nuevoTokenOpaco } from '../seguridad/azar';
import { DIAS_SESION_PORTAL } from '../seguridad/cookies';
import { hashearClave, obtenerHashSenuelo, verificarClave } from '../seguridad/password';
import { MAX_INTENTOS as MAX_INTENTOS_EQUIPO, MINUTOS_BLOQUEO as MINUTOS_BLOQUEO_EQUIPO, type Contexto } from './auth';
import { encolarCorreo } from './correo';
import { ErrorApp } from './errores';
import { pedirRecuperacionEquipo } from './recuperar-clave';

// Cuentas del portal (P-9): correo + contraseña, con verificación del correo y recuperación por
// enlace. "Ingresar con Google" se suma en la Fase 2. Reglas de seguridad:
// - Registrarse y pedir recuperación responden siempre lo mismo: no revelan si un correo tiene cuenta.
// - Los enlaces son de un solo uso, vencen, y uno nuevo invalida los anteriores. El token viaja en
//   el fragmento de la dirección (#), así no queda en registros de servidores ni en el Referer.
// - Se guarda solo el hash de tokens y sesiones. Varios intentos fallidos bloquean la cuenta un rato.

export const MIN_CLAVE_PORTAL = 10;
export const VERSION_POLITICA = '2026-12';
const HORAS_VERIFICACION = 24;
const MINUTOS_RECUPERACION = 60;
const SEGUNDOS_ENTRE_CORREOS = 60;
const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 15;

const secreto = () => config().JWT_REFRESH_SECRET;
const hash = (t: string) => hashToken(t, secreto());
const normalizarEmail = (e: string) => e.trim().toLowerCase();

function direccion(ruta: string): string {
  const base = config().APP_URL;
  if (!base) throw new Error('Falta APP_URL para armar los enlaces de los correos.');
  return `${base.replace(/\/$/, '')}${ruta}`;
}
const enlace = (ruta: string, token: string) => `${direccion(ruta)}#t=${token}`;

const credencialesMal = () => new ErrorApp(401, 'credenciales', 'Correo o contraseña incorrectos.');
const enlaceMal = () => new ErrorApp(400, 'enlace_invalido', 'El enlace venció o ya se usó. Pedí uno nuevo.');

export interface CuentaPortal {
  id: number;
  email: string;
  nombre: string;
  personaId: number;
}

async function nuevaSesion(ex: Ejecutor, cuentaId: number, ctx: Contexto): Promise<string> {
  const token = nuevoTokenOpaco();
  await repo.crearSesion(ex, { cuentaId, tokenHash: hash(token), dias: DIAS_SESION_PORTAL, ip: ctx.ip, agente: ctx.agente });
  await repo.registrarIngreso(ex, cuentaId);
  return token;
}

async function mandarVerificacion(ex: Ejecutor, c: { id: number; email: string; nombre: string; persona_id: number }): Promise<void> {
  const token = nuevoTokenOpaco();
  await repo.crearEnlace(ex, { cuentaId: c.id, proposito: 'verificar_email', tokenHash: hash(token), minutos: HORAS_VERIFICACION * 60 });
  await encolarCorreo(ex, {
    plantilla: 'portal.verificar_email',
    destinatario: c.email,
    personaId: c.persona_id,
    entidad: 'cuenta_portal',
    entidadId: c.id,
    variables: { nombre: c.nombre, enlace: enlace('/portal/verificar', token), horas: String(HORAS_VERIFICACION) },
  });
}

/** ¿Pasó el tiempo mínimo desde el último correo de ese tipo? Evita usar el formulario para mandar ráfagas. */
async function puedeMandar(ex: Ejecutor, cuentaId: number, p: repo.Proposito): Promise<boolean> {
  const s = await repo.segundosDesdeUltimoEnlace(ex, cuentaId, p);
  return s === null || s >= SEGUNDOS_ENTRE_CORREOS;
}

export interface DatosRegistro {
  nombre: string;
  apellido: string | null;
  email: string;
  clave: string;
  aceptaComunicaciones: boolean;
}

/**
 * Alta de cuenta. Si el correo ya tiene cuenta, no se dice: se le manda un aviso a ese correo
 * ("ya tenés cuenta") y la respuesta es la misma. La cuenta queda sin verificar hasta usar el enlace.
 */
export async function registrar(d: DatosRegistro, ctx: Contexto): Promise<void> {
  const email = normalizarEmail(d.email);
  // El hash se calcula siempre, exista o no la cuenta: así las dos respuestas tardan lo mismo.
  const passwordHash = await hashearClave(d.clave);
  await enTransaccion(async (cx) => {
    const existente = await repo.cuentaPorEmail(cx, email, true);
    if (existente) {
      if (existente.email_verificado_en === null && existente.activa && !existente.eliminado_en) {
        if (await puedeMandar(cx, existente.id, 'verificar_email')) await mandarVerificacion(cx, existente);
      } else if (await puedeMandar(cx, existente.id, 'recuperar_clave')) {
        await encolarCorreo(cx, {
          plantilla: 'portal.cuenta_existente',
          destinatario: existente.email,
          personaId: existente.persona_id,
          entidad: 'cuenta_portal',
          entidadId: existente.id,
          variables: { enlace: direccion('/portal/recuperar') },
        });
      }
      return;
    }
    const personaId = (await repo.personaSinCuentaPorEmail(cx, email)) ?? (await repo.crearPersona(cx, { nombre: d.nombre.trim(), apellido: d.apellido?.trim() || null, email }));
    const id = await repo.crearCuenta(cx, { personaId, email, passwordHash });
    await repo.registrarConsentimiento(cx, { personaId, finalidad: 'tratamiento_datos', otorgado: true, version: VERSION_POLITICA, ip: ctx.ip, agente: ctx.agente });
    await repo.registrarConsentimiento(cx, { personaId, finalidad: 'comunicaciones_comerciales', otorgado: d.aceptaComunicaciones, version: VERSION_POLITICA, ip: ctx.ip, agente: ctx.agente });
    await mandarVerificacion(cx, { id, email, nombre: d.nombre.trim(), persona_id: personaId });
    await auditoria.registrar(cx, { usuarioId: null, accion: 'portal.registro', entidad: 'cuenta_portal', entidadId: id, ip: ctx.ip });
  });
}

/** Confirma el correo con el enlace y deja la sesión abierta. */
export async function verificarEmail(token: string, ctx: Contexto): Promise<string> {
  return enTransaccion(async (cx) => {
    const cuentaId = await repo.consumirEnlace(cx, hash(token), 'verificar_email');
    if (!cuentaId) throw enlaceMal();
    const c = await repo.cuentaPorId(cx, cuentaId, true);
    if (!c || !c.activa || c.eliminado_en) throw enlaceMal();
    await repo.marcarVerificada(cx, cuentaId);
    await auditoria.registrar(cx, { usuarioId: null, accion: 'portal.email_verificado', entidad: 'cuenta_portal', entidadId: cuentaId, ip: ctx.ip });
    return nuevaSesion(cx, cuentaId, ctx);
  });
}

/**
 * Alguien del equipo que entra por el portal con su usuario del panel: con la contraseña correcta se
 * le indica que ingrese por el panel (no revela nada a quien no la sabe). Con la incorrecta cuenta
 * como intento fallido del usuario del equipo, para que el portal no sirva para probar contraseñas
 * sin bloqueo. Sin usuario del equipo, el mismo tiempo que con una cuenta real.
 */
async function credencialesDelEquipo(ex: Ejecutor, email: string, clave: string): Promise<void> {
  const u = await usuarios.buscarPorEmail(ex, email);
  const bloqueado = !!u?.bloqueado_hasta && u.bloqueado_hasta.getTime() > Date.now();
  if (!u || !u.activo || u.es_soporte || bloqueado) {
    await verificarClave(await obtenerHashSenuelo(), clave);
    return;
  }
  if (await verificarClave(u.password_hash, clave)) {
    throw new ErrorApp(409, 'cuenta_equipo', 'Ese correo y esa contraseña son de tu usuario del equipo de la inmobiliaria. El equipo ingresa por el panel.');
  }
  await usuarios.registrarFallo(ex, u.id, MAX_INTENTOS_EQUIPO, MINUTOS_BLOQUEO_EQUIPO);
}

export async function ingresar(emailIngresado: string, clave: string, ctx: Contexto): Promise<string> {
  const db = pool();
  const c = await repo.cuentaPorEmail(db, normalizarEmail(emailIngresado));
  if (!c || !c.password_hash || !c.activa || c.eliminado_en) {
    await credencialesDelEquipo(db, normalizarEmail(emailIngresado), clave);
    throw credencialesMal();
  }
  if (c.bloqueada_hasta && c.bloqueada_hasta.getTime() > Date.now()) {
    throw new ErrorApp(423, 'bloqueada', `Demasiados intentos. Probá de nuevo en ${MINUTOS_BLOQUEO} minutos o recuperá tu contraseña.`);
  }
  if (!(await verificarClave(c.password_hash, clave))) {
    if (await repo.registrarFallo(db, c.id, MAX_INTENTOS, MINUTOS_BLOQUEO)) {
      throw new ErrorApp(423, 'bloqueada', `Demasiados intentos. Probá de nuevo en ${MINUTOS_BLOQUEO} minutos o recuperá tu contraseña.`);
    }
    throw credencialesMal();
  }
  // Solo después de la contraseña correcta se dice que falta verificar (no revela nada a un tercero).
  if (!c.email_verificado_en) throw new ErrorApp(403, 'email_sin_verificar', 'Confirmá tu correo con el enlace que te mandamos. Si no lo encontrás, pedí otro.');
  return enTransaccion((cx) => nuevaSesion(cx, c.id, ctx));
}

export interface DatosGoogle {
  /** Identificador estable de la cuenta de Google (claim "sub"). */
  sub: string;
  email: string;
  nombre: string;
  apellido: string | null;
}

/**
 * "Ingresar con Google" (P-9). Con el identificador de Google se encuentra la cuenta; si no hay,
 * se vincula la del mismo correo (Google ya verificó que es suyo) o se crea una nueva, verificada y
 * sin contraseña. Al continuar con Google la persona acepta la política de privacidad (se registra);
 * las comunicaciones comerciales quedan sin aceptar hasta que las pida.
 */
export async function ingresarConGoogle(g: DatosGoogle, ctx: Contexto): Promise<string> {
  const email = normalizarEmail(g.email);
  return enTransaccion(async (cx) => {
    let c = await repo.cuentaPorGoogle(cx, g.sub, true);
    if (!c) {
      const porEmail = await repo.cuentaPorEmail(cx, email, true);
      if (porEmail) {
        // Ya vinculada a otra cuenta de Google con el mismo correo: no se pisa.
        if (porEmail.google_sub && porEmail.google_sub !== g.sub) throw new ErrorApp(409, 'google_otra_cuenta', 'Tu correo ya está vinculado a otra cuenta de Google. Ingresá con tu contraseña.');
        await repo.vincularGoogle(cx, porEmail.id, g.sub);
        await auditoria.registrar(cx, { usuarioId: null, accion: 'portal.google_vinculada', entidad: 'cuenta_portal', entidadId: porEmail.id, ip: ctx.ip });
        c = porEmail;
      } else {
        const personaId = (await repo.personaSinCuentaPorEmail(cx, email)) ?? (await repo.crearPersona(cx, { nombre: g.nombre.trim().slice(0, 80) || email.split('@')[0]!, apellido: g.apellido?.trim().slice(0, 80) || null, email }));
        const id = await repo.crearCuentaGoogle(cx, { personaId, email, sub: g.sub });
        await repo.registrarConsentimiento(cx, { personaId, finalidad: 'tratamiento_datos', otorgado: true, version: VERSION_POLITICA, ip: ctx.ip, agente: ctx.agente });
        await repo.registrarConsentimiento(cx, { personaId, finalidad: 'comunicaciones_comerciales', otorgado: false, version: VERSION_POLITICA, ip: ctx.ip, agente: ctx.agente });
        await auditoria.registrar(cx, { usuarioId: null, accion: 'portal.registro_google', entidad: 'cuenta_portal', entidadId: id, ip: ctx.ip });
        return nuevaSesion(cx, id, ctx);
      }
    }
    if (!c.activa || c.eliminado_en) throw new ErrorApp(403, 'cuenta_inactiva', 'Esta cuenta está desactivada. Escribinos si necesitás ayuda.');
    return nuevaSesion(cx, c.id, ctx);
  });
}

/** Vuelve a mandar el enlace de verificación. Responde siempre lo mismo. */
export async function reenviarVerificacion(emailIngresado: string): Promise<void> {
  await enTransaccion(async (cx) => {
    const c = await repo.cuentaPorEmail(cx, normalizarEmail(emailIngresado), true);
    if (!c || c.email_verificado_en || !c.activa || c.eliminado_en) return;
    if (await puedeMandar(cx, c.id, 'verificar_email')) await mandarVerificacion(cx, c);
  });
}

/**
 * "Olvidé mi contraseña": manda un enlace si la cuenta existe. Responde siempre lo mismo. Si el
 * correo no tiene cuenta de cliente pero es de alguien del equipo, le llega el enlace del panel.
 */
export async function pedirRecuperacion(emailIngresado: string, ip: string | null = null): Promise<void> {
  await enTransaccion(async (cx) => {
    const c = await repo.cuentaPorEmail(cx, normalizarEmail(emailIngresado), true);
    if (!c || !c.activa || c.eliminado_en) {
      await pedirRecuperacionEquipo(cx, emailIngresado, ip);
      return;
    }
    if (!(await puedeMandar(cx, c.id, 'recuperar_clave'))) return;
    const token = nuevoTokenOpaco();
    await repo.crearEnlace(cx, { cuentaId: c.id, proposito: 'recuperar_clave', tokenHash: hash(token), minutos: MINUTOS_RECUPERACION });
    await encolarCorreo(cx, {
      plantilla: 'portal.recuperar_clave',
      destinatario: c.email,
      personaId: c.persona_id,
      entidad: 'cuenta_portal',
      entidadId: c.id,
      variables: { nombre: c.nombre, enlace: enlace('/portal/recuperar/nueva', token), minutos: String(MINUTOS_RECUPERACION) },
    });
  });
}

/**
 * Elige la contraseña nueva con el enlace. Cierra todas las sesiones abiertas, da el correo por
 * verificado (quien recibió el enlace es dueño de la casilla) y abre una sesión nueva.
 */
export async function confirmarRecuperacion(token: string, nueva: string, ctx: Contexto): Promise<string> {
  const passwordHash = await hashearClave(nueva);
  return enTransaccion(async (cx) => {
    const cuentaId = await repo.consumirEnlace(cx, hash(token), 'recuperar_clave');
    if (!cuentaId) throw enlaceMal();
    const c = await repo.cuentaPorId(cx, cuentaId, true);
    if (!c || !c.activa || c.eliminado_en) throw enlaceMal();
    await repo.cambiarClave(cx, cuentaId, passwordHash);
    await repo.marcarVerificada(cx, cuentaId);
    await repo.revocarSesionesDe(cx, cuentaId);
    await auditoria.registrar(cx, { usuarioId: null, accion: 'portal.clave_recuperada', entidad: 'cuenta_portal', entidadId: cuentaId, ip: ctx.ip });
    return nuevaSesion(cx, cuentaId, ctx);
  });
}

// ── Acceso del propietario ────────────────────────────────────────────────────

export const DIAS_INVITACION = 7;

/**
 * Da acceso al portal a un titular invitado desde la ficha de la propiedad. Si ya tiene cuenta, la
 * marca como propietario y le avisa. Si no, le crea una sin contraseña usable y le manda un enlace
 * para elegirla (vale 7 días). Devuelve qué pasó, para mostrarlo en el panel.
 */
export async function darAccesoPropietario(
  cx: Ejecutor,
  d: { personaId: number; email: string; nombre: string; agente: string; propiedad: string },
): Promise<'invitada' | 'avisada' | 'reciente'> {
  const email = normalizarEmail(d.email);
  const propia = await repo.cuentaDePersona(cx, d.personaId);
  if (propia) {
    if (!propia.activa || propia.eliminado_en) throw new ErrorApp(409, 'cuenta_inactiva', 'Esa persona dio de baja su cuenta del sitio. Pedile que se registre de nuevo.');
    await repo.marcarPropietario(cx, propia.id);
    // Ya tiene contraseña o Google: alcanza con avisarle. Si nunca la eligió, se le reenvía el enlace.
    if (!propia.email_verificado_en) return mandarInvitacion(cx, propia, d);
    const s = await repo.segundosDesdeCorreo(cx, propia.id, 'propietario.acceso');
    if (s !== null && s < SEGUNDOS_ENTRE_CORREOS) return 'reciente';
    await encolarCorreo(cx, {
      plantilla: 'propietario.acceso',
      destinatario: propia.email,
      personaId: d.personaId,
      entidad: 'cuenta_portal',
      entidadId: propia.id,
      variables: { nombre: d.nombre, agente: d.agente, propiedad: d.propiedad, enlace: direccion('/mi-cuenta#propiedades') },
    });
    return 'avisada';
  }
  if (await repo.cuentaPorEmail(cx, email)) {
    throw new ErrorApp(409, 'correo_en_uso', 'Ese correo ya tiene una cuenta del sitio a nombre de otra persona. Revisá el correo del titular.');
  }
  // Contraseña al azar que nadie conoce: la cuenta queda sin poder usarse hasta que elija la suya.
  const id = await repo.crearCuenta(cx, { personaId: d.personaId, email, passwordHash: await hashearClave(nuevoTokenOpaco()) });
  await repo.marcarPropietario(cx, id);
  return mandarInvitacion(cx, (await repo.cuentaPorId(cx, id))!, d);
}

async function mandarInvitacion(cx: Ejecutor, c: repo.CuentaFila, d: { personaId: number; nombre: string; agente: string; propiedad: string }): Promise<'invitada' | 'reciente'> {
  if (!(await puedeMandar(cx, c.id, 'recuperar_clave'))) return 'reciente';
  const token = nuevoTokenOpaco();
  await repo.crearEnlace(cx, { cuentaId: c.id, proposito: 'recuperar_clave', tokenHash: hash(token), minutos: DIAS_INVITACION * 24 * 60 });
  await encolarCorreo(cx, {
    plantilla: 'propietario.invitacion',
    destinatario: c.email,
    personaId: d.personaId,
    entidad: 'cuenta_portal',
    entidadId: c.id,
    variables: { nombre: d.nombre, agente: d.agente, propiedad: d.propiedad, enlace: enlace('/portal/bienvenida', token), dias: String(DIAS_INVITACION) },
  });
  return 'invitada';
}

/** Enlace a una página del sitio, para los correos que arma otro servicio. */
export const urlDelSitio = (ruta: string) => direccion(ruta);

export async function salir(token: string | undefined): Promise<void> {
  if (token) await repo.revocarSesion(pool(), hash(token));
}

/** Cuenta de la sesión del portal (cookie inm_portal), o null. */
export async function cuentaDeSesion(token: string | undefined): Promise<CuentaPortal | null> {
  if (!token || token.length > 100) return null;
  const db = pool();
  const s = await repo.sesionVigente(db, hash(token));
  if (!s) return null;
  await repo.tocarSesion(db, s.sesion_id);
  const c = await repo.cuentaPorId(db, s.cuenta_id);
  return c && { id: c.id, email: c.email, nombre: c.nombre, personaId: c.persona_id };
}
