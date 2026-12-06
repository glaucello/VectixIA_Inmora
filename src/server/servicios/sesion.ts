import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { config } from '../config';
import { pool } from '../db';
import * as sesiones from '../repos/sesiones';
import { COOKIE_ACCESO } from '../seguridad/cookies';
import * as usuarios from '../repos/usuarios';
import { verificarAcceso } from '../seguridad/tokens';
import { unirPermisos, type PermisosEfectivos } from '@/dominio/permisos';
import { tienePermiso, type Permiso } from './permisos';

export interface Usuario {
  id: number;
  email: string;
  nombre: string;
  /** Cuenta de soporte de VectixIA: cada ingreso se audita y se avisa al admin. */
  esSoporte: boolean;
  /** Nombres de sus roles, para mostrar. */
  roles: string[];
  permisos: PermisosEfectivos;
  sesionId: number;
}

/**
 * Valida el token de acceso Y que la sesión siga vigente en MySQL (no revocada, usuario activo).
 * Así cerrar sesión o dar de baja a alguien corta el acceso enseguida, sin esperar 15 minutos.
 */
export async function sesionDesdeToken(token: string | undefined): Promise<Usuario | null> {
  if (!token) return null;
  const datos = await verificarAcceso(token, config().JWT_ACCESS_SECRET);
  if (!datos) return null;
  const s = await sesiones.buscarSesionVigente(pool(), datos.sesionId, datos.usuarioId);
  if (!s) return null;
  // Roles y permisos se leen de la base, no del token: si el admin los cambia, rigen desde el próximo pedido.
  const [roles, permisos] = await Promise.all([usuarios.rolesDe(pool(), s.usuario_id), usuarios.permisosDe(pool(), s.usuario_id)]);
  return {
    id: s.usuario_id,
    email: s.email,
    nombre: s.nombre,
    esSoporte: s.es_soporte === 1,
    roles: roles.map((r) => r.nombre),
    permisos: unirPermisos(permisos),
    sesionId: datos.sesionId,
  };
}

/** Sesión de la página actual (una consulta por pedido gracias a `cache`). */
export const sesionActual = cache(async (): Promise<Usuario | null> => {
  const c = await cookies();
  return sesionDesdeToken(c.get(COOKIE_ACCESO)?.value);
});

/** Para páginas: exige sesión y, si se indica, un permiso. Nunca confía en el proxy. */
export async function requerirSesionPagina(permiso?: Permiso): Promise<Usuario> {
  const u = await sesionActual();
  if (!u) redirect('/login');
  if (permiso && !tienePermiso(u, permiso)) redirect('/sin-permiso');
  return u;
}
