import 'server-only';
import { HIJOS_PERMITIDOS, NOMBRE_TIPO_UBICACION, rutaHija, slug, type TipoUbicacion, type Ubicacion } from '@/dominio/maestros';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/ubicaciones';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Ubicaciones: provincias, partidos y localidades vienen de Georef (datos oficiales, se cargan con
// las migraciones); los barrios de fuera de CABA y los sub-barrios los carga cada inmobiliaria.

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa ubicación.');

export const hijos = (padreId: number | null) => repo.hijos(pool(), padreId);
export const camino = (id: number) => repo.camino(pool(), id);

/** Autocompletar (mínimo 2 letras). Los formularios solo ofrecen las activas. */
export async function buscar(q: string, o: { soloActivas?: boolean; limite?: number } = {}): Promise<Ubicacion[]> {
  const t = q.trim().replace(/\s+/g, ' ');
  if (t.length < 2) return [];
  return repo.buscar(pool(), t.slice(0, 80), { soloActivas: o.soloActivas ?? true, limite: o.limite ?? 15 });
}

export interface DatosNueva {
  padreId: number;
  tipo: TipoUbicacion;
  nombre: string;
  lat: number | null;
  lon: number | null;
}

async function slugLibre(ex: Ejecutor, padreId: number, nombre: string, salvoId = 0): Promise<string> {
  const base = slug(nombre);
  let s = base;
  for (let i = 2; await repo.slugOcupado(ex, padreId, s, salvoId); i++) s = `${base}-${i}`;
  return s;
}

export async function crear(u: Usuario, d: DatosNueva, ip: string | null): Promise<number> {
  exigir(u, 'maestros.editar');
  return enTransaccion(async (cx) => {
    const padre = await repo.porId(cx, d.padreId, true);
    if (!padre) throw noExiste();
    if (!HIJOS_PERMITIDOS[padre.tipo].includes(d.tipo)) {
      const validos = HIJOS_PERMITIDOS[padre.tipo].map((t) => NOMBRE_TIPO_UBICACION[t].toLowerCase());
      throw new ErrorApp(
        400,
        'tipo_no_permitido',
        validos.length ? `Dentro de ${padre.nombre} solo se puede agregar: ${validos.join(' o ')}.` : `Dentro de ${padre.nombre} no se agregan ubicaciones.`,
      );
    }
    if (await repo.nombreRepetido(cx, padre.id, d.nombre)) throw new ErrorApp(409, 'nombre_repetido', `Ya hay una ubicación "${d.nombre}" dentro de ${padre.nombre}.`);
    const id = await repo.crear(cx, {
      padreId: padre.id,
      tipo: d.tipo,
      nombre: d.nombre,
      slug: await slugLibre(cx, padre.id, d.nombre),
      ruta: rutaHija(d.nombre, padre),
      // Sin coordenadas propias, toma el centro del padre (el pin se ajusta después en el mapa).
      lat: d.lat ?? padre.lat,
      lon: d.lon ?? padre.lon,
    });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'ubicaciones.creada', entidad: 'ubicaciones', entidadId: id, despues: d, ip });
    return id;
  });
}

/** Al renombrar, se rehace la ruta de toda la rama (los hijos la incluyen). */
async function rehacerRutas(ex: Ejecutor, padre: Ubicacion): Promise<void> {
  for (const h of await repo.hijos(ex, padre.id)) {
    const ruta = rutaHija(h.nombre, padre);
    await repo.cambiarRuta(ex, h.id, ruta);
    await rehacerRutas(ex, { ...h, ruta });
  }
}

export async function editar(u: Usuario, id: number, d: { nombre: string; activa: boolean }, ip: string | null): Promise<void> {
  exigir(u, 'maestros.editar');
  await enTransaccion(async (cx) => {
    const antes = await repo.porId(cx, id, true);
    if (!antes) throw noExiste();
    const padre = antes.padreId ? await repo.porId(cx, antes.padreId) : null;
    if (padre && (await repo.nombreRepetido(cx, padre.id, d.nombre, id))) throw new ErrorApp(409, 'nombre_repetido', `Ya hay una ubicación "${d.nombre}" dentro de ${padre.nombre}.`);
    const renombrada = d.nombre !== antes.nombre;
    // El slug (dirección del portal) no cambia: un enlace ya publicado sigue andando.
    const ruta = !renombrada ? antes.ruta : padre ? rutaHija(d.nombre, padre) : d.nombre;
    await repo.editar(cx, id, { nombre: d.nombre, ruta, activa: d.activa });
    if (renombrada) await rehacerRutas(cx, { ...antes, nombre: d.nombre, ruta });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'ubicaciones.editada', entidad: 'ubicaciones', entidadId: id, antes: { nombre: antes.nombre, activa: antes.activa }, despues: d, ip });
  });
}
