import 'server-only';
import { ALCANCES, PERMISOS, type Alcance } from '@/dominio/permisos';
import { ROLES_NO_ASIGNABLES, ROLES_PERMISOS_FIJOS, claveDeRol, conAlcance, type PermisoCatalogo, type RolGestion } from '@/dominio/usuarios';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/roles';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Roles y permisos (permiso usuarios.gestionar). Los roles del sistema no se borran ni se renombran;
// sus permisos se pueden ajustar, salvo el administrador (siempre todo) y soporte (lo define VectixIA).

const fijo = (clave: string) => (ROLES_PERMISOS_FIJOS as readonly string[]).includes(clave);

export async function catalogo(u: Usuario): Promise<PermisoCatalogo[]> {
  exigir(u, 'usuarios.gestionar');
  return repo.catalogoPermisos(pool());
}

export async function listar(u: Usuario): Promise<RolGestion[]> {
  exigir(u, 'usuarios.gestionar');
  const [roles, permisos] = await Promise.all([repo.listar(pool()), repo.permisosDeRoles(pool())]);
  return roles.map((r) => ({
    id: r.id,
    clave: r.clave,
    nombre: r.nombre,
    descripcion: r.descripcion,
    deSistema: r.de_sistema === 1,
    permisosFijos: fijo(r.clave),
    asignable: !(ROLES_NO_ASIGNABLES as readonly string[]).includes(r.clave),
    usuarios: r.usuarios,
    permisos: permisos.filter((p) => p.rol_id === r.id).map(({ permiso, alcance }) => ({ permiso, alcance })),
  }));
}

export interface DatosRol {
  nombre: string;
  descripcion: string | null;
  permisos: { permiso: string; alcance: Alcance }[];
}

/** Permisos válidos y sin repetir; donde el alcance no aplica, queda "todos". */
async function limpiarPermisos(ex: Ejecutor, lista: DatosRol['permisos']): Promise<{ permiso: string; alcance: Alcance }[]> {
  const modulo = new Map((await repo.catalogoPermisos(ex)).map((p) => [p.clave, p.modulo]));
  const vistos = new Map<string, Alcance>();
  for (const p of lista) {
    if (!(PERMISOS as readonly string[]).includes(p.permiso) || !modulo.has(p.permiso)) throw new ErrorApp(400, 'permiso_desconocido', `Permiso desconocido: ${p.permiso}.`);
    if (!(ALCANCES as readonly string[]).includes(p.alcance)) throw new ErrorApp(400, 'alcance_invalido', 'Alcance inválido.');
    vistos.set(p.permiso, conAlcance(modulo.get(p.permiso)!) ? p.alcance : 'todos');
  }
  return [...vistos].map(([permiso, alcance]) => ({ permiso, alcance }));
}

async function nombreLibre(ex: Ejecutor, nombre: string, salvoId = 0) {
  if (await repo.existeNombre(ex, nombre, salvoId)) throw new ErrorApp(409, 'nombre_repetido', 'Ya hay un rol con ese nombre.');
}

export async function crear(u: Usuario, d: DatosRol, ip: string | null): Promise<number> {
  exigir(u, 'usuarios.gestionar');
  return enTransaccion(async (cx) => {
    const nombre = d.nombre.trim();
    await nombreLibre(cx, nombre);
    const permisos = await limpiarPermisos(cx, d.permisos);
    let clave = claveDeRol(nombre);
    for (let i = 2; await repo.existeClave(cx, clave); i++) clave = `${claveDeRol(nombre).slice(0, 34)}-${i}`;
    const id = await repo.crear(cx, { clave, nombre, descripcion: d.descripcion?.trim() || null });
    await repo.reemplazarPermisos(cx, id, permisos);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'rol.crear', entidad: 'rol', entidadId: id, despues: { clave, nombre, permisos }, ip });
    return id;
  });
}

/** Rige desde el próximo pedido de cada persona con ese rol. */
export async function editar(u: Usuario, id: number, d: DatosRol, ip: string | null): Promise<void> {
  exigir(u, 'usuarios.gestionar');
  await enTransaccion(async (cx) => {
    const r = await repo.buscar(cx, id, true);
    if (!r) throw new ErrorApp(404, 'no_encontrado', 'No encontramos ese rol.');
    if (fijo(r.clave)) throw new ErrorApp(409, 'rol_fijo', r.clave === 'admin' ? 'El administrador tiene siempre todos los permisos.' : 'Los permisos de soporte los define VectixIA.');
    const permisos = await limpiarPermisos(cx, d.permisos);
    const antes = (await repo.permisosDeRoles(cx)).filter((p) => p.rol_id === id).map(({ permiso, alcance }) => ({ permiso, alcance }));
    // Los roles del sistema conservan nombre y descripción (el código y la documentación se refieren a ellos).
    if (!r.de_sistema) {
      const nombre = d.nombre.trim();
      await nombreLibre(cx, nombre, id);
      await repo.editar(cx, id, { nombre, descripcion: d.descripcion?.trim() || null });
    }
    await repo.reemplazarPermisos(cx, id, permisos);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'rol.editar', entidad: 'rol', entidadId: id, antes: { nombre: r.nombre, permisos: antes }, despues: { nombre: d.nombre, permisos }, ip });
  });
}

export async function borrar(u: Usuario, id: number, ip: string | null): Promise<void> {
  exigir(u, 'usuarios.gestionar');
  await enTransaccion(async (cx) => {
    const r = await repo.buscar(cx, id, true);
    if (!r) throw new ErrorApp(404, 'no_encontrado', 'No encontramos ese rol.');
    if (r.de_sistema) throw new ErrorApp(409, 'rol_sistema', 'Los roles del sistema no se borran.');
    const usos = await repo.usosDeRol(cx, id);
    if (usos) throw new ErrorApp(409, 'rol_en_uso', `Hay ${usos === 1 ? 'una persona' : `${usos} personas`} con este rol. Cambiales el rol antes de borrarlo.`);
    await repo.borrar(cx, id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'rol.borrar', entidad: 'rol', entidadId: id, antes: { clave: r.clave, nombre: r.nombre }, ip });
  });
}
