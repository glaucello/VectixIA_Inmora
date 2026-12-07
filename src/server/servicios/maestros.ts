import 'server-only';
import { slug, type GrupoAmenity, type Maestros, type TipoMotivo } from '@/dominio/maestros';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/maestros';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Tablas maestras (permiso maestros.editar para cambiarlas; cualquiera con sesión las lee, porque
// las usan los formularios de propiedades, oportunidades y visitas). No se borran: se desactivan.

export async function leer(): Promise<Maestros> {
  const db = pool();
  const [tipos, amenities, motivos] = await Promise.all([repo.tipos(db), repo.amenities(db), repo.motivos(db)]);
  return { tipos, amenities, motivos };
}

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos ese registro.');
const repetido = (que: string) => new ErrorApp(409, 'nombre_repetido', `Ya hay ${que} con ese nombre.`);

export interface DatosTipo { nombre: string; orden: number; usaAmbientes: boolean; activo: boolean }

export async function crearTipo(u: Usuario, d: DatosTipo, ip: string | null): Promise<number> {
  exigir(u, 'maestros.editar');
  const s = slug(d.nombre);
  return enTransaccion(async (cx) => {
    if (await repo.repetido(cx, 'tipos_propiedad', { nombre: d.nombre, slug: s, clave: s.replace(/-/g, '_').slice(0, 30) })) throw repetido('un tipo');
    const id = await repo.crearTipo(cx, { ...d, clave: s.replace(/-/g, '_').slice(0, 30), slug: s });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'maestros.tipo_creado', entidad: 'tipos_propiedad', entidadId: id, despues: d, ip });
    return id;
  });
}

export async function editarTipo(u: Usuario, id: number, d: DatosTipo, ip: string | null): Promise<void> {
  exigir(u, 'maestros.editar');
  await enTransaccion(async (cx) => {
    const antes = await repo.porId(cx, 'tipos_propiedad', id);
    if (!antes) throw noExiste();
    if (await repo.repetido(cx, 'tipos_propiedad', { nombre: d.nombre }, id)) throw repetido('un tipo');
    // La clave y el slug no cambian: los usan las direcciones del portal (/venta/departamento/...).
    await repo.editarTipo(cx, id, d);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'maestros.tipo_editado', entidad: 'tipos_propiedad', entidadId: id, antes, despues: d, ip });
  });
}

export interface DatosAmenity { nombre: string; grupo: GrupoAmenity; esFiltro: boolean; orden: number; activo: boolean }

export async function crearAmenity(u: Usuario, d: DatosAmenity, ip: string | null): Promise<number> {
  exigir(u, 'maestros.editar');
  const clave = slug(d.nombre).replace(/-/g, '_').slice(0, 40);
  return enTransaccion(async (cx) => {
    if (await repo.repetido(cx, 'amenities', { nombre: d.nombre, clave })) throw repetido('una característica');
    const id = await repo.crearAmenity(cx, { ...d, clave });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'maestros.amenity_creado', entidad: 'amenities', entidadId: id, despues: d, ip });
    return id;
  });
}

export async function editarAmenity(u: Usuario, id: number, d: DatosAmenity, ip: string | null): Promise<void> {
  exigir(u, 'maestros.editar');
  await enTransaccion(async (cx) => {
    const antes = await repo.porId(cx, 'amenities', id);
    if (!antes) throw noExiste();
    if (await repo.repetido(cx, 'amenities', { nombre: d.nombre }, id)) throw repetido('una característica');
    await repo.editarAmenity(cx, id, d);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'maestros.amenity_editado', entidad: 'amenities', entidadId: id, antes, despues: d, ip });
  });
}

export interface DatosMotivo { tipo: TipoMotivo; nombre: string; orden: number; activo: boolean }

export async function crearMotivo(u: Usuario, d: DatosMotivo, ip: string | null): Promise<number> {
  exigir(u, 'maestros.editar');
  return enTransaccion(async (cx) => {
    if (await repo.repetido(cx, 'motivos', { nombre: d.nombre }, 0, ['tipo', d.tipo])) throw repetido('un motivo de ese tipo');
    const id = await repo.crearMotivo(cx, d);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'maestros.motivo_creado', entidad: 'motivos', entidadId: id, despues: d, ip });
    return id;
  });
}

export async function editarMotivo(u: Usuario, id: number, d: DatosMotivo, ip: string | null): Promise<void> {
  exigir(u, 'maestros.editar');
  await enTransaccion(async (cx) => {
    const antes = await repo.porId(cx, 'motivos', id);
    if (!antes) throw noExiste();
    if (await repo.repetido(cx, 'motivos', { nombre: d.nombre }, id, ['tipo', d.tipo])) throw repetido('un motivo de ese tipo');
    await repo.editarMotivo(cx, id, d);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'maestros.motivo_editado', entidad: 'motivos', entidadId: id, antes, despues: d, ip });
  });
}
