// Permisos del backoffice: las reglas puras viven en src/dominio/permisos.ts (los componentes también las usan).
// Se verifica en el servidor en cada Route Handler, Server Action y servicio.
export { PERMISOS, tienePermiso, alcanceDe, type Permiso, type Alcance, type PermisosEfectivos } from '@/dominio/permisos';

/** Pantalla de inicio del backoffice. */
export function inicioPara(_u: unknown): string {
  return '/panel';
}
