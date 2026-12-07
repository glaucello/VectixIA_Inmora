import 'server-only';
import { randomBytes } from 'node:crypto';
import { ROLES_NO_ASIGNABLES, type Sucursal, type UsuarioGestion } from '@/dominio/usuarios';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as rolesRepo from '../repos/roles';
import * as sesiones from '../repos/sesiones';
import type { Ejecutor } from '../repos/tipos';
import * as repo from '../repos/usuarios';
import { hashearClave } from '../seguridad/password';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Configuración → Usuarios y roles (permiso usuarios.gestionar). Los cambios de roles rigen desde el
// próximo pedido de esa persona: los permisos se leen de la base en cada pedido, no del token.

const ALFABETO = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O, 1/l/I

/** Contraseña temporal de 16 caracteres (≈ 92 bits), en grupos para dictarla sin errores. */
export function claveTemporal(): string {
  const b = randomBytes(16);
  let s = '';
  for (const x of b) s += ALFABETO[x % ALFABETO.length];
  return s.match(/.{4}/g)!.join('-');
}

const aGestion = (u: repo.UsuarioListado): UsuarioGestion => ({
  id: u.id,
  email: u.email,
  nombre: u.nombre,
  telefono: u.telefono,
  matricula: u.matricula,
  sucursalId: u.sucursal_id,
  sucursal: u.sucursal,
  roles: u.roles ? u.roles.split(',') : [],
  esSoporte: u.es_soporte === 1,
  estado: !u.activo ? 'desactivado' : u.debe_cambiar_clave && !u.ultimo_acceso ? 'invitado' : 'activo',
  mfaActivo: u.mfa_activo === 1,
  ultimoAcceso: u.ultimo_acceso ? u.ultimo_acceso.toISOString() : null,
});

export async function listar(u: Usuario): Promise<UsuarioGestion[]> {
  exigir(u, 'usuarios.gestionar');
  return (await repo.listarParaGestion(pool())).map(aGestion);
}

export async function listarSucursales(u: Usuario): Promise<Sucursal[]> {
  exigir(u, 'usuarios.gestionar');
  return repo.sucursales(pool());
}

export interface DatosUsuario {
  email: string;
  nombre: string;
  telefono: string | null;
  matricula: string | null;
  sucursalId: number;
  roles: string[];
}

/** Valida roles y sucursal contra la base; devuelve los datos limpios. */
async function validar(ex: Ejecutor, d: DatosUsuario): Promise<DatosUsuario> {
  const roles = [...new Set(d.roles)];
  if (!roles.length) throw new ErrorApp(400, 'sin_rol', 'Elegí al menos un rol.');
  if (roles.some((r) => (ROLES_NO_ASIGNABLES as readonly string[]).includes(r))) {
    throw new ErrorApp(400, 'rol_no_asignable', 'El rol de soporte lo asigna VectixIA.');
  }
  const existentes = new Set((await rolesRepo.listar(ex)).map((r) => r.clave));
  if (roles.some((r) => !existentes.has(r))) throw new ErrorApp(400, 'rol_desconocido', 'Uno de los roles elegidos ya no existe. Recargá la página.');
  if (!(await repo.sucursales(ex)).some((s) => s.id === d.sucursalId)) throw new ErrorApp(400, 'sucursal_desconocida', 'Elegí una sucursal de la lista.');
  return {
    email: d.email.trim().toLowerCase(),
    nombre: d.nombre.trim(),
    telefono: d.telefono?.trim() || null,
    matricula: d.matricula?.trim() || null,
    sucursalId: d.sucursalId,
    roles,
  };
}

const correoRepetido = (e: unknown): never => {
  if ((e as { code?: string })?.code === 'ER_DUP_ENTRY') throw new ErrorApp(409, 'email_existente', 'Ya existe un usuario con ese correo.');
  throw e;
};

/**
 * "Invitar usuario": alta con contraseña temporal que se muestra una sola vez. En el primer ingreso
 * la persona elige su contraseña y configura el segundo factor (obligatorio).
 */
export async function invitar(u: Usuario, d: DatosUsuario, ip: string | null): Promise<{ id: number; claveTemporal: string }> {
  exigir(u, 'usuarios.gestionar');
  const clave = claveTemporal();
  const passwordHash = await hashearClave(clave);
  const id = await enTransaccion(async (cx) => {
    const v = await validar(cx, d);
    const id = await repo.crearInvitado(cx, { ...v, passwordHash, invitadoPor: u.id }).catch(correoRepetido);
    await repo.asignarRoles(cx, id, v.roles);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'usuario.invitar', entidad: 'usuario', entidadId: id, despues: { ...v }, ip });
    return id;
  });
  return { id, claveTemporal: clave };
}

async function objetivo(ex: Ejecutor, id: number): Promise<repo.UsuarioFila> {
  const o = await repo.buscarPorId(ex, id, true);
  if (!o) throw new ErrorApp(404, 'no_encontrado', 'No encontramos ese usuario.');
  return o;
}

const esAdmin = async (ex: Ejecutor, id: number) => (await repo.rolesDe(ex, id)).some((r) => r.clave === 'admin');

/** Nunca puede quedar la inmobiliaria sin un administrador activo. */
async function cuidarUltimoAdmin(ex: Ejecutor, o: repo.UsuarioFila, pierdeAdmin: boolean): Promise<void> {
  if (!pierdeAdmin || !o.activo || !(await esAdmin(ex, o.id))) return;
  if ((await repo.contarAdminsActivos(ex)) <= 1) throw new ErrorApp(409, 'ultimo_admin', 'Tiene que quedar al menos un administrador activo.');
}

/** Datos, sucursal y roles. Las cuentas de soporte de VectixIA no se editan acá (solo se desactivan). */
export async function editar(u: Usuario, id: number, d: DatosUsuario, ip: string | null): Promise<void> {
  exigir(u, 'usuarios.gestionar');
  await enTransaccion(async (cx) => {
    const o = await objetivo(cx, id);
    if (o.es_soporte) throw new ErrorApp(409, 'soporte', 'Las cuentas de soporte de VectixIA no se editan. Podés desactivarlas.');
    const v = await validar(cx, d);
    const antes = { roles: (await repo.rolesDe(cx, id)).map((r) => r.clave) };
    const pierdeAdmin = antes.roles.includes('admin') && !v.roles.includes('admin');
    if (pierdeAdmin && id === u.id) throw new ErrorApp(409, 'propio', 'No podés quitarte a vos mismo el rol de administrador.');
    await cuidarUltimoAdmin(cx, o, pierdeAdmin);
    await repo.editarDatos(cx, id, v).catch(correoRepetido);
    await repo.asignarRoles(cx, id, v.roles);
    await auditoria.registrar(cx, {
      usuarioId: u.id,
      accion: 'usuario.editar',
      entidad: 'usuario',
      entidadId: id,
      antes: { email: o.email, nombre: o.nombre, ...antes },
      despues: v,
      ip,
    });
  });
}

/** Desactivar corta el acceso al instante (se cierran sus sesiones). Nadie se desactiva a sí mismo. */
export async function cambiarActivo(u: Usuario, id: number, activo: boolean, ip: string | null): Promise<void> {
  exigir(u, 'usuarios.gestionar');
  if (id === u.id && !activo) throw new ErrorApp(409, 'propio', 'No podés desactivar tu propio usuario.');
  await enTransaccion(async (cx) => {
    const o = await objetivo(cx, id);
    if (!!o.activo === activo) return;
    if (!activo) await cuidarUltimoAdmin(cx, o, true);
    await repo.cambiarActivo(cx, id, activo);
    if (!activo) await sesiones.revocarSesionesDeUsuario(cx, id, 'desactivado');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: activo ? 'usuario.reactivar' : 'usuario.desactivar', entidad: 'usuario', entidadId: id, ip });
  });
}

/**
 * Restablecer el acceso (olvidó la contraseña o perdió el teléfono): contraseña temporal nueva,
 * segundo factor a configurar de nuevo y todas sus sesiones cerradas.
 */
export async function restablecerAcceso(u: Usuario, id: number, ip: string | null): Promise<{ claveTemporal: string }> {
  exigir(u, 'usuarios.gestionar');
  if (id === u.id) throw new ErrorApp(409, 'propio', 'Para tu propio usuario, cambiá la contraseña desde Mi cuenta.');
  const clave = claveTemporal();
  const hash = await hashearClave(clave);
  await enTransaccion(async (cx) => {
    const o = await objetivo(cx, id);
    if (o.es_soporte) throw new ErrorApp(409, 'soporte', 'El acceso de soporte lo administra VectixIA.');
    await repo.cambiarClave(cx, id, hash, true);
    await repo.reiniciarMfa(cx, id);
    await sesiones.revocarSesionesDeUsuario(cx, id, 'acceso_restablecido');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'usuario.restablecer_acceso', entidad: 'usuario', entidadId: id, ip });
  });
  return { claveTemporal: clave };
}
