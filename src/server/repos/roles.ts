import 'server-only';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

export interface RolFila {
  id: number;
  clave: string;
  nombre: string;
  descripcion: string | null;
  de_sistema: number;
  usuarios: number;
}

const SELECT_ROL = `SELECT r.id, r.clave, r.nombre, r.descripcion, r.de_sistema,
    (SELECT COUNT(*) FROM usuario_roles ur JOIN usuarios u ON u.id = ur.usuario_id WHERE ur.rol_id = r.id AND u.activo = 1) AS usuarios
  FROM roles r`;

const normalizar = (r: RolFila): RolFila => ({ ...r, id: Number(r.id), usuarios: Number(r.usuarios) });

export async function listar(ex: Ejecutor): Promise<RolFila[]> {
  return (await filas<RolFila>(ex, `${SELECT_ROL} ORDER BY r.de_sistema DESC, r.id`)).map(normalizar);
}

export async function buscar(ex: Ejecutor, id: number, paraActualizar = false): Promise<RolFila | null> {
  const f = await fila<RolFila>(ex, `${SELECT_ROL} WHERE r.id = ?${paraActualizar ? ' FOR UPDATE' : ''}`, [id]);
  return f && normalizar(f);
}

export async function existeClave(ex: Ejecutor, clave: string): Promise<boolean> {
  return !!(await fila(ex, 'SELECT 1 AS x FROM roles WHERE clave = ?', [clave]));
}

export async function existeNombre(ex: Ejecutor, nombre: string, salvoId = 0): Promise<boolean> {
  return !!(await fila(ex, 'SELECT 1 AS x FROM roles WHERE nombre = ? AND id <> ?', [nombre, salvoId]));
}

/** Todos los permisos de todos los roles (pocos: se leen de una vez). */
export async function permisosDeRoles(ex: Ejecutor): Promise<{ rol_id: number; permiso: string; alcance: 'propios' | 'sucursal' | 'todos' }[]> {
  const r = await filas<{ rol_id: number; permiso: string; alcance: 'propios' | 'sucursal' | 'todos' }>(
    ex,
    'SELECT rol_id, permiso_clave AS permiso, alcance FROM rol_permisos ORDER BY permiso_clave',
  );
  return r.map((x) => ({ ...x, rol_id: Number(x.rol_id) }));
}

export async function catalogoPermisos(ex: Ejecutor): Promise<{ clave: string; modulo: string; descripcion: string }[]> {
  return filas(ex, 'SELECT clave, modulo, descripcion FROM permisos ORDER BY modulo, clave');
}

export async function crear(ex: Ejecutor, d: { clave: string; nombre: string; descripcion: string | null }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO roles (clave, nombre, descripcion, de_sistema) VALUES (?, ?, ?, 0)', [d.clave, d.nombre, d.descripcion]);
  return Number(r.insertId);
}

export async function editar(ex: Ejecutor, id: number, d: { nombre: string; descripcion: string | null }): Promise<void> {
  await ejecutar(ex, 'UPDATE roles SET nombre = ?, descripcion = ? WHERE id = ?', [d.nombre, d.descripcion, id]);
}

export async function reemplazarPermisos(ex: Ejecutor, id: number, permisos: { permiso: string; alcance: string }[]): Promise<void> {
  await ejecutar(ex, 'DELETE FROM rol_permisos WHERE rol_id = ?', [id]);
  if (!permisos.length) return;
  await ejecutar(
    ex,
    `INSERT INTO rol_permisos (rol_id, permiso_clave, alcance) VALUES ${permisos.map(() => '(?, ?, ?)').join(', ')}`,
    permisos.flatMap((p) => [id, p.permiso, p.alcance]),
  );
}

/** Usuarios (activos o no) con el rol: un rol en uso no se borra. */
export async function usosDeRol(ex: Ejecutor, id: number): Promise<number> {
  const f = await fila<{ n: number }>(ex, 'SELECT COUNT(*) AS n FROM usuario_roles WHERE rol_id = ?', [id]);
  return Number(f?.n ?? 0);
}

export async function borrar(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'DELETE FROM roles WHERE id = ? AND de_sistema = 0', [id]);
}
