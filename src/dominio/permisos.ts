// Permisos del backoffice (RBAC granular, migración 001).
// Los roles y qué permiso tiene cada uno viven en la base (roles, rol_permisos): el administrador
// los podrá ajustar. El código solo conoce las CLAVES de permiso, que son fijas; una prueba
// verifica que esta lista coincida con la que siembra la migración.
// Ocultar un botón no es control de acceso: cada servicio vuelve a verificar en el servidor.

export const PERMISOS = [
  'configuracion.ver',
  'configuracion.editar',
  'marca.editar',
  'marca.publicar',
  'usuarios.gestionar',
  'auditoria.ver',
  'maestros.editar',
  'propiedades.ver',
  'propiedades.crear',
  'propiedades.editar',
  'propiedades.precio',
  'propiedades.publicar',
  'propiedades.baja',
  'propiedades.importar',
  'propiedades.documentos',
  'tasaciones.gestionar',
  'llaves.gestionar',
  'personas.ver',
  'personas.editar',
  'personas.fusionar',
  'oportunidades.ver',
  'oportunidades.editar',
  'oportunidades.asignar',
  'visitas.gestionar',
  'crm.reglas',
  'operaciones.ver',
  'operaciones.editar',
  'operaciones.cerrar',
  'comisiones.ver',
  'comisiones.reglas',
  'comisiones.preparar',
  'comisiones.aprobar',
  'comisiones.pagar',
  'facturacion.emitir',
  'facturacion.configurar',
  'cobros.registrar',
  'alquileres.gestionar',
  'alquileres.liquidar',
  'reportes.ver',
  'integraciones.gestionar',
] as const;

export type Permiso = (typeof PERMISOS)[number];

/** Sobre qué datos rige un permiso: los propios, los de su sucursal o todos. */
export const ALCANCES = ['propios', 'sucursal', 'todos'] as const;
export type Alcance = (typeof ALCANCES)[number];

/** Permisos efectivos de una persona: la unión de sus roles, con el alcance más amplio. */
export type PermisosEfectivos = Partial<Record<Permiso, Alcance>>;

export const esPermiso = (v: string): v is Permiso => (PERMISOS as readonly string[]).includes(v);

/** Une los permisos de todos los roles de una persona. Si dos roles dan el mismo permiso, gana el alcance más amplio. */
export function unirPermisos(filas: { permiso: string; alcance: string }[]): PermisosEfectivos {
  const r: PermisosEfectivos = {};
  for (const f of filas) {
    if (!esPermiso(f.permiso) || !(ALCANCES as readonly string[]).includes(f.alcance)) continue;
    const nuevo = f.alcance as Alcance;
    const previo = r[f.permiso];
    if (!previo || ALCANCES.indexOf(nuevo) > ALCANCES.indexOf(previo)) r[f.permiso] = nuevo;
  }
  return r;
}

export function tienePermiso(u: { permisos: PermisosEfectivos }, permiso: Permiso): boolean {
  return u.permisos[permiso] !== undefined;
}

/** Alcance con que la persona tiene el permiso (null si no lo tiene). */
export function alcanceDe(u: { permisos: PermisosEfectivos }, permiso: Permiso): Alcance | null {
  return u.permisos[permiso] ?? null;
}
