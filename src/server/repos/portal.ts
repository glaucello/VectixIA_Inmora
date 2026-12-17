import 'server-only';
import { ejecutar, fila, type Ejecutor } from './tipos';

// Cuentas del portal (buscadores y, desde la Fase 3, propietarios). Separadas de los usuarios
// internos: otra tabla, otra cookie, otra sesión. Una cuenta nunca da acceso al backoffice.

export interface CuentaFila {
  id: number;
  persona_id: number;
  email: string;
  nombre: string;
  password_hash: string | null;
  google_sub: string | null;
  email_verificado_en: Date | null;
  activa: number;
  intentos_fallidos: number;
  bloqueada_hasta: Date | null;
  eliminado_en: Date | null;
}

const SELECT_CUENTA = `SELECT c.id, c.persona_id, c.email, p.nombre, c.password_hash, c.google_sub, c.email_verificado_en, c.activa,
    c.intentos_fallidos, c.bloqueada_hasta, c.eliminado_en
  FROM cuentas_portal c JOIN personas p ON p.id = c.persona_id`;

const normalizar = (c: CuentaFila | null) => c && { ...c, id: Number(c.id), persona_id: Number(c.persona_id) };

export async function cuentaPorEmail(ex: Ejecutor, email: string, paraActualizar = false): Promise<CuentaFila | null> {
  return normalizar(await fila<CuentaFila>(ex, `${SELECT_CUENTA} WHERE c.email = ?${paraActualizar ? ' FOR UPDATE' : ''}`, [email]));
}

export async function cuentaPorId(ex: Ejecutor, id: number, paraActualizar = false): Promise<CuentaFila | null> {
  return normalizar(await fila<CuentaFila>(ex, `${SELECT_CUENTA} WHERE c.id = ?${paraActualizar ? ' FOR UPDATE' : ''}`, [id]));
}

export async function cuentaDePersona(ex: Ejecutor, personaId: number): Promise<CuentaFila | null> {
  return normalizar(await fila<CuentaFila>(ex, `${SELECT_CUENTA} WHERE c.persona_id = ? FOR UPDATE`, [personaId]));
}

/** Segundos desde el último correo de esa plantilla a la cuenta (null si nunca se mandó). */
export async function segundosDesdeCorreo(ex: Ejecutor, cuentaId: number, plantilla: string): Promise<number | null> {
  const f = await fila<{ s: number | null }>(
    ex,
    "SELECT TIMESTAMPDIFF(SECOND, MAX(creado_en), UTC_TIMESTAMP(3)) AS s FROM correos_enviados WHERE entidad = 'cuenta_portal' AND entidad_id = ? AND plantilla = ?",
    [cuentaId, plantilla],
  );
  return f?.s === null || f?.s === undefined ? null : Number(f.s);
}

export async function marcarPropietario(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE cuentas_portal SET es_propietario = 1 WHERE id = ? AND es_propietario = 0', [id]);
}

/** Persona ya cargada con ese correo y sin cuenta (p. ej. dejó una consulta antes): se reusa. */
export async function personaSinCuentaPorEmail(ex: Ejecutor, email: string): Promise<number | null> {
  const f = await fila<{ id: number }>(
    ex,
    `SELECT p.id FROM personas p LEFT JOIN cuentas_portal c ON c.persona_id = p.id
      WHERE p.email = ? AND p.eliminado_en IS NULL AND p.fusionada_en_id IS NULL AND c.id IS NULL
      ORDER BY p.id LIMIT 1 FOR UPDATE`,
    [email],
  );
  return f ? Number(f.id) : null;
}

export async function crearPersona(ex: Ejecutor, d: { nombre: string; apellido: string | null; email: string }): Promise<number> {
  const r = await ejecutar(ex, "INSERT INTO personas (nombre, apellido, email, origen, origen_detalle) VALUES (?, ?, ?, 'web', 'Registro en el portal')", [
    d.nombre,
    d.apellido,
    d.email,
  ]);
  return Number(r.insertId);
}

export async function crearCuenta(ex: Ejecutor, d: { personaId: number; email: string; passwordHash: string }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO cuentas_portal (persona_id, email, password_hash) VALUES (?, ?, ?)', [d.personaId, d.email, d.passwordHash]);
  return Number(r.insertId);
}

export async function cuentaPorGoogle(ex: Ejecutor, sub: string, paraActualizar = false): Promise<CuentaFila | null> {
  return normalizar(await fila<CuentaFila>(ex, `${SELECT_CUENTA} WHERE c.google_sub = ?${paraActualizar ? ' FOR UPDATE' : ''}`, [sub]));
}

/** Alta desde Google: sin contraseña y con el correo ya verificado (lo verificó Google). */
export async function crearCuentaGoogle(ex: Ejecutor, d: { personaId: number; email: string; sub: string }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO cuentas_portal (persona_id, email, google_sub, email_verificado_en) VALUES (?, ?, ?, NOW(3))', [d.personaId, d.email, d.sub]);
  return Number(r.insertId);
}

/** Vincula Google a una cuenta existente con el mismo correo (y lo da por verificado). */
export async function vincularGoogle(ex: Ejecutor, id: number, sub: string): Promise<void> {
  await ejecutar(ex, 'UPDATE cuentas_portal SET google_sub = ?, email_verificado_en = COALESCE(email_verificado_en, NOW(3)) WHERE id = ?', [sub, id]);
}

export async function registrarConsentimiento(
  ex: Ejecutor,
  d: { personaId: number; finalidad: 'tratamiento_datos' | 'comunicaciones_comerciales'; otorgado: boolean; version: string; ip: string | null; agente: string | null },
): Promise<void> {
  await ejecutar(
    ex,
    "INSERT INTO consentimientos (persona_id, finalidad, otorgado, texto_version, canal, formulario, ip, agente) VALUES (?, ?, ?, ?, 'registro', 'registro_portal', ?, ?)",
    [d.personaId, d.finalidad, d.otorgado ? 1 : 0, d.version, d.ip, d.agente?.slice(0, 255) ?? null],
  );
}

export async function marcarVerificada(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE cuentas_portal SET email_verificado_en = COALESCE(email_verificado_en, UTC_TIMESTAMP(3)) WHERE id = ?', [id]);
}

export async function cambiarClave(ex: Ejecutor, id: number, passwordHash: string): Promise<void> {
  await ejecutar(ex, 'UPDATE cuentas_portal SET password_hash = ?, intentos_fallidos = 0, bloqueada_hasta = NULL WHERE id = ?', [passwordHash, id]);
}

/** Suma un intento fallido y bloquea si se llegó al máximo. Devuelve si quedó bloqueada. */
export async function registrarFallo(ex: Ejecutor, id: number, maximo: number, minutos: number): Promise<boolean> {
  await ejecutar(
    ex,
    `UPDATE cuentas_portal
        SET intentos_fallidos = intentos_fallidos + 1,
            bloqueada_hasta = IF(intentos_fallidos >= ?, UTC_TIMESTAMP(3) + INTERVAL ? MINUTE, bloqueada_hasta)
      WHERE id = ?`,
    [maximo, minutos, id],
  );
  const c = await fila<{ bloqueada_hasta: Date | null }>(ex, 'SELECT bloqueada_hasta FROM cuentas_portal WHERE id = ?', [id]);
  return !!c?.bloqueada_hasta && c.bloqueada_hasta.getTime() > Date.now();
}

export async function registrarIngreso(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE cuentas_portal SET intentos_fallidos = 0, bloqueada_hasta = NULL, ultimo_acceso = UTC_TIMESTAMP(3) WHERE id = ?', [id]);
}

// ---------- Sesiones ----------

export async function crearSesion(ex: Ejecutor, d: { cuentaId: number; tokenHash: string; dias: number; ip: string | null; agente: string | null }): Promise<void> {
  await ejecutar(
    ex,
    'INSERT INTO sesiones_portal (cuenta_id, token_hash, expira_en, ip, agente) VALUES (?, ?, UTC_TIMESTAMP(3) + INTERVAL ? DAY, ?, ?)',
    [d.cuentaId, d.tokenHash, d.dias, d.ip, d.agente?.slice(0, 255) ?? null],
  );
}

/** Sesión vigente (no vencida ni revocada) de una cuenta activa, con verificación hecha. */
export async function sesionVigente(ex: Ejecutor, tokenHash: string): Promise<{ sesion_id: number; cuenta_id: number } | null> {
  const f = await fila<{ sesion_id: number; cuenta_id: number }>(
    ex,
    `SELECT s.id AS sesion_id, s.cuenta_id FROM sesiones_portal s JOIN cuentas_portal c ON c.id = s.cuenta_id
      WHERE s.token_hash = ? AND s.revocada_en IS NULL AND s.expira_en > UTC_TIMESTAMP(3)
        AND c.activa = 1 AND c.eliminado_en IS NULL AND c.email_verificado_en IS NOT NULL`,
    [tokenHash],
  );
  return f && { sesion_id: Number(f.sesion_id), cuenta_id: Number(f.cuenta_id) };
}

export async function tocarSesion(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE sesiones_portal SET ultimo_uso = UTC_TIMESTAMP(3) WHERE id = ? AND ultimo_uso < UTC_TIMESTAMP(3) - INTERVAL 5 MINUTE', [id]);
}

export async function revocarSesion(ex: Ejecutor, tokenHash: string): Promise<void> {
  await ejecutar(ex, 'UPDATE sesiones_portal SET revocada_en = UTC_TIMESTAMP(3) WHERE token_hash = ? AND revocada_en IS NULL', [tokenHash]);
}

export async function revocarSesionesDe(ex: Ejecutor, cuentaId: number): Promise<void> {
  await ejecutar(ex, 'UPDATE sesiones_portal SET revocada_en = UTC_TIMESTAMP(3) WHERE cuenta_id = ? AND revocada_en IS NULL', [cuentaId]);
}

// ---------- Enlaces de un solo uso (verificar correo, recuperar contraseña) ----------

export type Proposito = 'verificar_email' | 'recuperar_clave';

export async function crearEnlace(ex: Ejecutor, d: { cuentaId: number; proposito: Proposito; tokenHash: string; minutos: number }): Promise<void> {
  // Un enlace nuevo invalida los anteriores del mismo tipo: vale solo el último correo.
  await ejecutar(ex, 'UPDATE enlaces_acceso SET usado_en = UTC_TIMESTAMP(3) WHERE cuenta_id = ? AND proposito = ? AND usado_en IS NULL', [d.cuentaId, d.proposito]);
  await ejecutar(ex, 'INSERT INTO enlaces_acceso (cuenta_id, proposito, token_hash, expira_en) VALUES (?, ?, ?, UTC_TIMESTAMP(3) + INTERVAL ? MINUTE)', [
    d.cuentaId,
    d.proposito,
    d.tokenHash,
    d.minutos,
  ]);
}

/** Segundos desde el último enlace de ese tipo (para no mandar correos en ráfaga). */
export async function segundosDesdeUltimoEnlace(ex: Ejecutor, cuentaId: number, proposito: Proposito): Promise<number | null> {
  const f = await fila<{ s: number | null }>(
    ex,
    'SELECT TIMESTAMPDIFF(SECOND, MAX(creado_en), UTC_TIMESTAMP(3)) AS s FROM enlaces_acceso WHERE cuenta_id = ? AND proposito = ?',
    [cuentaId, proposito],
  );
  return f?.s === null || f?.s === undefined ? null : Number(f.s);
}

/** Consume un enlace válido (sin usar y sin vencer). Devuelve la cuenta, o null si no sirve. */
export async function consumirEnlace(ex: Ejecutor, tokenHash: string, proposito: Proposito): Promise<number | null> {
  const f = await fila<{ id: number; cuenta_id: number }>(
    ex,
    `SELECT id, cuenta_id FROM enlaces_acceso
      WHERE token_hash = ? AND proposito = ? AND usado_en IS NULL AND expira_en > UTC_TIMESTAMP(3) FOR UPDATE`,
    [tokenHash, proposito],
  );
  if (!f) return null;
  await ejecutar(ex, 'UPDATE enlaces_acceso SET usado_en = UTC_TIMESTAMP(3) WHERE id = ?', [f.id]);
  return Number(f.cuenta_id);
}
