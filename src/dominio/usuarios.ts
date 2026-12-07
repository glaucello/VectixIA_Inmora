// Configuración → Usuarios y roles: tipos y reglas puras compartidas por la pantalla y el servidor.
// Un usuario puede tener varios roles; sus permisos son la unión (gana el alcance más amplio).
import type { Alcance } from './permisos';

/** Roles cuyo conjunto de permisos no se edita: el admin siempre tiene todo; soporte lo administra VectixIA. */
export const ROLES_PERMISOS_FIJOS = ['admin', 'soporte'] as const;
/** Roles que no se asignan desde la pantalla: las cuentas de soporte las crea VectixIA, auditadas. */
export const ROLES_NO_ASIGNABLES = ['soporte'] as const;

export const LARGOS_USUARIO = { nombre: 120, email: 254, telefono: 40, matricula: 40, nombreRol: 80, descripcionRol: 255 } as const;

/**
 * Módulos cuyos permisos rigen sobre datos de personas concretas (propiedades, contactos,
 * oportunidades, operaciones): ahí tiene sentido elegir "propios", "su sucursal" o "todos".
 * En el resto (configuración, facturación, reportes…) el alcance es siempre "todos".
 */
export const MODULOS_CON_ALCANCE = ['inventario', 'crm', 'operaciones'] as const;

export const NOMBRE_MODULO: Record<string, string> = {
  configuracion: 'Configuración',
  inventario: 'Propiedades',
  crm: 'Clientes y agenda',
  operaciones: 'Operaciones y comisiones',
  facturacion: 'Facturación y cobros',
  alquileres: 'Alquileres',
  reportes: 'Reportes',
};

export const NOMBRE_ALCANCE: Record<Alcance, string> = { propios: 'Solo lo propio', sucursal: 'Su sucursal', todos: 'Todo' };

export type EstadoUsuario = 'activo' | 'invitado' | 'desactivado';

export interface UsuarioGestion {
  id: number;
  email: string;
  nombre: string;
  telefono: string | null;
  matricula: string | null;
  sucursalId: number;
  sucursal: string;
  roles: string[];
  esSoporte: boolean;
  estado: EstadoUsuario;
  mfaActivo: boolean;
  ultimoAcceso: string | null;
}

export interface PermisoCatalogo {
  clave: string;
  modulo: string;
  descripcion: string;
}

export interface RolGestion {
  id: number;
  clave: string;
  nombre: string;
  descripcion: string | null;
  deSistema: boolean;
  /** Admin y soporte: no se cambian sus permisos. */
  permisosFijos: boolean;
  asignable: boolean;
  usuarios: number;
  permisos: { permiso: string; alcance: Alcance }[];
}

export interface Sucursal {
  id: number;
  nombre: string;
}

export const conAlcance = (modulo: string) => (MODULOS_CON_ALCANCE as readonly string[]).includes(modulo);

/** Clave estable de un rol nuevo a partir del nombre ("Agente junior" → "agente-junior"). */
export function claveDeRol(nombre: string): string {
  const base = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || 'rol';
}
