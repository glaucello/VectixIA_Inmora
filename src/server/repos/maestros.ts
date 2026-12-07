import 'server-only';
import type { Amenity, GrupoAmenity, Motivo, TipoMotivo, TipoPropiedad } from '@/dominio/maestros';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

const b = (v: number) => v === 1;

export async function tipos(ex: Ejecutor): Promise<TipoPropiedad[]> {
  const r = await filas<{ id: number; clave: string; nombre: string; orden: number; usa_ambientes: number; activo: number }>(
    ex,
    'SELECT id, clave, nombre, orden, usa_ambientes, activo FROM tipos_propiedad ORDER BY orden, nombre',
  );
  return r.map((x) => ({ id: x.id, clave: x.clave, nombre: x.nombre, orden: x.orden, usaAmbientes: b(x.usa_ambientes), activo: b(x.activo) }));
}

export async function amenities(ex: Ejecutor): Promise<Amenity[]> {
  const r = await filas<{ id: number; clave: string; nombre: string; grupo: GrupoAmenity; es_filtro: number; orden: number; activo: number }>(
    ex,
    'SELECT id, clave, nombre, grupo, es_filtro, orden, activo FROM amenities ORDER BY FIELD(grupo, "unidad", "edificio", "legal", "servicios"), orden, nombre',
  );
  return r.map((x) => ({ id: x.id, clave: x.clave, nombre: x.nombre, grupo: x.grupo, esFiltro: b(x.es_filtro), orden: x.orden, activo: b(x.activo) }));
}

export async function motivos(ex: Ejecutor): Promise<Motivo[]> {
  const r = await filas<{ id: number; tipo: TipoMotivo; nombre: string; orden: number; activo: number }>(
    ex,
    'SELECT id, tipo, nombre, orden, activo FROM motivos ORDER BY tipo, orden, nombre',
  );
  return r.map((x) => ({ ...x, activo: b(x.activo) }));
}

export type Tabla = 'tipos_propiedad' | 'amenities' | 'motivos';

export async function porId<T>(ex: Ejecutor, tabla: Tabla, id: number): Promise<T | null> {
  return fila<T>(ex, `SELECT * FROM ${tabla} WHERE id = ? FOR UPDATE`, [id]);
}

/** ¿Hay otro registro con ese nombre (o esa clave/slug)? Comparación sin mayúsculas ni acentos (collation). */
export async function repetido(ex: Ejecutor, tabla: Tabla, campos: Record<string, string>, salvoId = 0, extra?: [string, string]): Promise<boolean> {
  const cond = Object.keys(campos).map((k) => `${k} = ?`).join(' OR ');
  const where = extra ? `(${cond}) AND ${extra[0]} = ?` : `(${cond})`;
  const params = [...Object.values(campos), ...(extra ? [extra[1]] : []), salvoId];
  return (await fila(ex, `SELECT id FROM ${tabla} WHERE ${where} AND id <> ? LIMIT 1`, params)) !== null;
}

export async function crearTipo(ex: Ejecutor, d: { clave: string; nombre: string; slug: string; orden: number; usaAmbientes: boolean; activo: boolean }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO tipos_propiedad (clave, nombre, slug, orden, usa_ambientes, activo) VALUES (?, ?, ?, ?, ?, ?)', [
    d.clave, d.nombre, d.slug, d.orden, d.usaAmbientes ? 1 : 0, d.activo ? 1 : 0,
  ]);
  return r.insertId;
}
export async function editarTipo(ex: Ejecutor, id: number, d: { nombre: string; orden: number; usaAmbientes: boolean; activo: boolean }): Promise<void> {
  await ejecutar(ex, 'UPDATE tipos_propiedad SET nombre = ?, orden = ?, usa_ambientes = ?, activo = ? WHERE id = ?', [d.nombre, d.orden, d.usaAmbientes ? 1 : 0, d.activo ? 1 : 0, id]);
}

export async function crearAmenity(ex: Ejecutor, d: { clave: string; nombre: string; grupo: GrupoAmenity; esFiltro: boolean; orden: number; activo: boolean }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO amenities (clave, nombre, grupo, es_filtro, orden, activo) VALUES (?, ?, ?, ?, ?, ?)', [
    d.clave, d.nombre, d.grupo, d.esFiltro ? 1 : 0, d.orden, d.activo ? 1 : 0,
  ]);
  return r.insertId;
}
export async function editarAmenity(ex: Ejecutor, id: number, d: { nombre: string; grupo: GrupoAmenity; esFiltro: boolean; orden: number; activo: boolean }): Promise<void> {
  await ejecutar(ex, 'UPDATE amenities SET nombre = ?, grupo = ?, es_filtro = ?, orden = ?, activo = ? WHERE id = ?', [d.nombre, d.grupo, d.esFiltro ? 1 : 0, d.orden, d.activo ? 1 : 0, id]);
}

export async function crearMotivo(ex: Ejecutor, d: { tipo: TipoMotivo; nombre: string; orden: number; activo: boolean }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO motivos (tipo, nombre, orden, activo) VALUES (?, ?, ?, ?)', [d.tipo, d.nombre, d.orden, d.activo ? 1 : 0]);
  return r.insertId;
}
export async function editarMotivo(ex: Ejecutor, id: number, d: { tipo: TipoMotivo; nombre: string; orden: number; activo: boolean }): Promise<void> {
  await ejecutar(ex, 'UPDATE motivos SET tipo = ?, nombre = ?, orden = ?, activo = ? WHERE id = ?', [d.tipo, d.nombre, d.orden, d.activo ? 1 : 0, id]);
}
