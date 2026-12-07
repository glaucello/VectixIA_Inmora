import 'server-only';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

export interface UsuarioFila {
  id: number;
  email: string;
  nombre: string;
  es_soporte: number;
  password_hash: string;
  debe_cambiar_clave: number;
  mfa_secreto: Buffer | null;
  mfa_secreto_pendiente: Buffer | null;
  mfa_activo: number;
  totp_ultimo_paso: number | null;
  activo: number;
  intentos_fallidos: number;
  bloqueado_hasta: Date | null;
  ultimo_acceso: Date | null;
  creado_en: Date;
}

const COLUMNAS = `id, email, nombre, es_soporte, password_hash, debe_cambiar_clave, mfa_secreto, mfa_secreto_pendiente, mfa_activo,
  totp_ultimo_paso, activo, intentos_fallidos, bloqueado_hasta, ultimo_acceso, creado_en`;

const normalizar = (u: UsuarioFila | null): UsuarioFila | null =>
  u && { ...u, id: Number(u.id), totp_ultimo_paso: u.totp_ultimo_paso === null ? null : Number(u.totp_ultimo_paso) };

export async function buscarPorEmail(ex: Ejecutor, email: string): Promise<UsuarioFila | null> {
  return normalizar(await fila<UsuarioFila>(ex, `SELECT ${COLUMNAS} FROM usuarios WHERE email = ?`, [email]));
}

export async function buscarPorId(ex: Ejecutor, id: number, paraActualizar = false): Promise<UsuarioFila | null> {
  return normalizar(
    await fila<UsuarioFila>(ex, `SELECT ${COLUMNAS} FROM usuarios WHERE id = ?${paraActualizar ? ' FOR UPDATE' : ''}`, [id]),
  );
}

export async function crear(ex: Ejecutor, d: { email: string; nombre: string; passwordHash: string }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO usuarios (email, nombre, password_hash) VALUES (?, ?, ?)', [d.email, d.nombre, d.passwordHash]);
  return Number(r.insertId);
}

/** Reemplaza los roles de una persona por los indicados (claves de la tabla roles). Devuelve cuántos encontró. */
export async function asignarRoles(ex: Ejecutor, usuarioId: number, claves: string[]): Promise<number> {
  await ejecutar(ex, 'DELETE FROM usuario_roles WHERE usuario_id = ?', [usuarioId]);
  if (!claves.length) return 0;
  const r = await ejecutar(
    ex,
    `INSERT INTO usuario_roles (usuario_id, rol_id) SELECT ?, id FROM roles WHERE clave IN (${claves.map(() => '?').join(', ')})`,
    [usuarioId, ...claves],
  );
  return r.affectedRows;
}

/** Roles de la persona (clave y nombre), para mostrar. */
export async function rolesDe(ex: Ejecutor, usuarioId: number): Promise<{ clave: string; nombre: string }[]> {
  return filas(
    ex,
    'SELECT r.clave, r.nombre FROM usuario_roles ur JOIN roles r ON r.id = ur.rol_id WHERE ur.usuario_id = ? ORDER BY r.id',
    [usuarioId],
  );
}

/** Permisos de todos los roles de la persona, con su alcance (puede repetir un permiso: se unen en el dominio). */
export async function permisosDe(ex: Ejecutor, usuarioId: number): Promise<{ permiso: string; alcance: string }[]> {
  return filas(
    ex,
    `SELECT rp.permiso_clave AS permiso, rp.alcance
       FROM usuario_roles ur JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE ur.usuario_id = ?`,
    [usuarioId],
  );
}

/** Suma un intento fallido y bloquea la cuenta si se llegó al máximo. Devuelve si quedó bloqueada. */
export async function registrarFallo(ex: Ejecutor, id: number, maximo: number, minutosBloqueo: number): Promise<boolean> {
  await ejecutar(
    ex,
    `UPDATE usuarios
        SET intentos_fallidos = intentos_fallidos + 1,
            bloqueado_hasta = IF(intentos_fallidos >= ?, UTC_TIMESTAMP(3) + INTERVAL ? MINUTE, bloqueado_hasta)
      WHERE id = ?`,
    [maximo, minutosBloqueo, id],
  );
  const u = await fila<{ bloqueado_hasta: Date | null }>(ex, 'SELECT bloqueado_hasta FROM usuarios WHERE id = ?', [id]);
  return !!u?.bloqueado_hasta && u.bloqueado_hasta.getTime() > Date.now();
}

/** Tras un bloqueo vencido, el contador vuelve a cero para que el siguiente intento no bloquee de nuevo. */
export async function limpiarBloqueoVencido(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL
      WHERE id = ? AND bloqueado_hasta IS NOT NULL AND bloqueado_hasta <= UTC_TIMESTAMP(3)`,
    [id],
  );
}

export async function registrarAccesoExitoso(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(
    ex,
    'UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso = UTC_TIMESTAMP(3) WHERE id = ?',
    [id],
  );
}

export async function guardarSecretoPendiente(ex: Ejecutor, id: number, cifrado: Buffer): Promise<void> {
  await ejecutar(ex, 'UPDATE usuarios SET mfa_secreto_pendiente = ? WHERE id = ? AND mfa_activo = 0', [cifrado, id]);
}

export async function activarMfa(ex: Ejecutor, id: number, cifrado: Buffer, paso: number): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE usuarios SET mfa_secreto = ?, mfa_secreto_pendiente = NULL, mfa_activo = 1, totp_ultimo_paso = ?
      WHERE id = ? AND mfa_activo = 0`,
    [cifrado, paso, id],
  );
}

/** Consume un paso TOTP. Devuelve false si ese paso (o uno posterior) ya se usó: código repetido. */
export async function consumirPasoTotp(ex: Ejecutor, id: number, paso: number): Promise<boolean> {
  const r = await ejecutar(
    ex,
    'UPDATE usuarios SET totp_ultimo_paso = ? WHERE id = ? AND (totp_ultimo_paso IS NULL OR totp_ultimo_paso < ?)',
    [paso, id, paso],
  );
  return r.affectedRows === 1;
}

// ---------- Gestión de usuarios (Configuración → Usuarios y roles) ----------

export async function cambiarActivo(ex: Ejecutor, id: number, activo: boolean): Promise<void> {
  await ejecutar(ex, 'UPDATE usuarios SET activo = ? WHERE id = ?', [activo ? 1 : 0, id]);
}

export async function cambiarClave(ex: Ejecutor, id: number, passwordHash: string, debeCambiar: boolean): Promise<void> {
  await ejecutar(ex, 'UPDATE usuarios SET password_hash = ?, debe_cambiar_clave = ?, intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = ?', [
    passwordHash,
    debeCambiar ? 1 : 0,
    id,
  ]);
}

/** Restablece el segundo factor: la persona lo vuelve a configurar en su próximo ingreso. */
export async function reiniciarMfa(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE usuarios SET mfa_activo = 0, mfa_secreto = NULL, mfa_secreto_pendiente = NULL, totp_ultimo_paso = NULL WHERE id = ?', [id]);
  await ejecutar(ex, 'DELETE FROM codigos_recuperacion WHERE usuario_id = ?', [id]);
}

/** Personas activas con el rol de administrador (para no dejar la inmobiliaria sin ninguno). */
export async function contarAdminsActivos(ex: Ejecutor): Promise<number> {
  const r = await fila<{ n: number }>(
    ex,
    `SELECT COUNT(DISTINCT u.id) AS n
       FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN roles r ON r.id = ur.rol_id
      WHERE r.clave = 'admin' AND u.activo = 1`,
  );
  return Number(r?.n ?? 0);
}

export interface UsuarioListado {
  id: number;
  email: string;
  nombre: string;
  telefono: string | null;
  matricula: string | null;
  sucursal_id: number;
  sucursal: string;
  es_soporte: number;
  activo: number;
  debe_cambiar_clave: number;
  mfa_activo: number;
  ultimo_acceso: Date | null;
  roles: string | null;
}

/** Equipo para la pantalla de gestión: datos, sucursal y claves de sus roles (separadas por coma). */
export async function listarParaGestion(ex: Ejecutor): Promise<UsuarioListado[]> {
  const r = await filas<UsuarioListado>(
    ex,
    `SELECT u.id, u.email, u.nombre, u.telefono, u.matricula, u.sucursal_id, s.nombre AS sucursal, u.es_soporte, u.activo,
            u.debe_cambiar_clave, u.mfa_activo, u.ultimo_acceso,
            (SELECT GROUP_CONCAT(r.clave ORDER BY r.id) FROM usuario_roles ur JOIN roles r ON r.id = ur.rol_id WHERE ur.usuario_id = u.id) AS roles
       FROM usuarios u JOIN sucursales s ON s.id = u.sucursal_id
      ORDER BY u.activo DESC, u.nombre`,
  );
  return r.map((u) => ({ ...u, id: Number(u.id), sucursal_id: Number(u.sucursal_id) }));
}

export interface DatosPersonales {
  email: string;
  nombre: string;
  telefono: string | null;
  matricula: string | null;
  sucursalId: number;
}

/** Alta desde "Invitar usuario": contraseña temporal que debe cambiar en el primer ingreso. */
export async function crearInvitado(ex: Ejecutor, d: DatosPersonales & { passwordHash: string; invitadoPor: number }): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO usuarios (email, nombre, telefono, matricula, sucursal_id, password_hash, debe_cambiar_clave, invitado_por)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [d.email, d.nombre, d.telefono, d.matricula, d.sucursalId, d.passwordHash, d.invitadoPor],
  );
  return Number(r.insertId);
}

export async function editarDatos(ex: Ejecutor, id: number, d: DatosPersonales): Promise<void> {
  await ejecutar(ex, 'UPDATE usuarios SET email = ?, nombre = ?, telefono = ?, matricula = ?, sucursal_id = ? WHERE id = ?', [
    d.email,
    d.nombre,
    d.telefono,
    d.matricula,
    d.sucursalId,
    id,
  ]);
}

export async function sucursales(ex: Ejecutor): Promise<{ id: number; nombre: string }[]> {
  const r = await filas<{ id: number; nombre: string }>(ex, 'SELECT id, nombre FROM sucursales WHERE activa = 1 ORDER BY nombre');
  return r.map((s) => ({ ...s, id: Number(s.id) }));
}
