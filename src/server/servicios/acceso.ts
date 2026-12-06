import 'server-only';
import type { Usuario } from './sesion';
import { prohibido } from './errores';
import { tienePermiso, type Permiso } from './permisos';

/** Cada servicio vuelve a verificar el permiso, aunque la ruta ya lo haya hecho. */
export function exigir(u: Usuario, permiso: Permiso): void {
  if (!tienePermiso(u, permiso)) throw prohibido();
}
