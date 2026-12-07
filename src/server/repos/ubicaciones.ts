import 'server-only';
import type { TipoUbicacion, Ubicacion } from '@/dominio/maestros';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

interface Fila {
  id: number;
  padre_id: number | null;
  tipo: TipoUbicacion;
  nombre: string;
  ruta: string;
  georef_id: string | null;
  activa: number;
  hijos: number;
  lat: number | null;
  lon: number | null;
}

const COLUMNAS = `u.id, u.padre_id, u.tipo, u.nombre, u.ruta, u.georef_id, u.activa,
  (SELECT COUNT(*) FROM ubicaciones h WHERE h.padre_id = u.id) AS hijos,
  ST_Latitude(u.centro) AS lat, ST_Longitude(u.centro) AS lon`;

const aUbicacion = (x: Fila): Ubicacion => ({
  id: x.id,
  padreId: x.padre_id,
  tipo: x.tipo,
  nombre: x.nombre,
  ruta: x.ruta,
  oficial: x.georef_id !== null,
  activa: x.activa === 1,
  hijos: Number(x.hijos),
  lat: x.lat === null ? null : Number(x.lat),
  lon: x.lon === null ? null : Number(x.lon),
});

/** Hijos directos (sin padre: las provincias), ordenados por nombre. */
export async function hijos(ex: Ejecutor, padreId: number | null): Promise<Ubicacion[]> {
  const r = await filas<Fila>(
    ex,
    `SELECT ${COLUMNAS} FROM ubicaciones u WHERE ${padreId === null ? 'u.padre_id IS NULL' : 'u.padre_id = ?'} ORDER BY u.nombre`,
    padreId === null ? [] : [padreId],
  );
  return r.map(aUbicacion);
}

/**
 * Autocompletar: busca en la ruta completa ("Palermo, CABA"), sin importar mayúsculas ni acentos.
 * Primero las que empiezan con lo escrito y las más chicas (barrio, localidad), después el resto.
 */
export async function buscar(ex: Ejecutor, q: string, o: { soloActivas: boolean; limite: number }): Promise<Ubicacion[]> {
  const patron = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  const r = await filas<Fila>(
    ex,
    `SELECT ${COLUMNAS} FROM ubicaciones u
      WHERE u.ruta LIKE ? ${o.soloActivas ? 'AND u.activa = 1' : ''}
      ORDER BY (u.nombre LIKE ?) DESC, FIELD(u.tipo, 'barrio', 'sub_barrio', 'localidad', 'partido', 'provincia'), CHAR_LENGTH(u.ruta), u.nombre
      LIMIT ${Math.min(50, Math.max(1, o.limite))}`,
    [`%${patron}%`, `${patron}%`],
  );
  return r.map(aUbicacion);
}

export async function porId(ex: Ejecutor, id: number, bloquear = false): Promise<Ubicacion | null> {
  const r = await fila<Fila>(ex, `SELECT ${COLUMNAS} FROM ubicaciones u WHERE u.id = ?${bloquear ? ' FOR UPDATE' : ''}`, [id]);
  return r && aUbicacion(r);
}

/** Camino desde la provincia hasta la ubicación (para las migas de pan). */
export async function camino(ex: Ejecutor, id: number): Promise<Ubicacion[]> {
  const r: Ubicacion[] = [];
  let actual = await porId(ex, id);
  while (actual && r.length < 8) {
    r.unshift(actual);
    actual = actual.padreId ? await porId(ex, actual.padreId) : null;
  }
  return r;
}

export async function slugOcupado(ex: Ejecutor, padreId: number, slug: string, salvoId = 0): Promise<boolean> {
  return (await fila(ex, 'SELECT id FROM ubicaciones WHERE padre_id = ? AND slug = ? AND id <> ?', [padreId, slug, salvoId])) !== null;
}

export async function nombreRepetido(ex: Ejecutor, padreId: number, nombre: string, salvoId = 0): Promise<boolean> {
  return (await fila(ex, 'SELECT id FROM ubicaciones WHERE padre_id = ? AND nombre = ? AND id <> ?', [padreId, nombre, salvoId])) !== null;
}

export async function crear(ex: Ejecutor, d: { padreId: number; tipo: TipoUbicacion; nombre: string; slug: string; ruta: string; lat: number | null; lon: number | null }): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO ubicaciones (padre_id, tipo, nombre, slug, ruta, centro) VALUES (?, ?, ?, ?, ?, ${d.lat === null ? 'NULL' : "ST_GeomFromText(?, 4326)"})`,
    [d.padreId, d.tipo, d.nombre, d.slug, d.ruta, ...(d.lat === null ? [] : [`POINT(${d.lat} ${d.lon})`])],
  );
  return r.insertId;
}

export async function editar(ex: Ejecutor, id: number, d: { nombre: string; ruta: string; activa: boolean }): Promise<void> {
  await ejecutar(ex, 'UPDATE ubicaciones SET nombre = ?, ruta = ?, activa = ? WHERE id = ?', [d.nombre, d.ruta, d.activa ? 1 : 0, id]);
}

export async function cambiarRuta(ex: Ejecutor, id: number, ruta: string): Promise<void> {
  await ejecutar(ex, 'UPDATE ubicaciones SET ruta = ? WHERE id = ?', [ruta, id]);
}
