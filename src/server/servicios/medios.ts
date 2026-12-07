import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ESTADOS_PORTAL } from '@/dominio/portal-busqueda';
import { MAX_MEDIOS, TAMANOS, type Medio, type Tamano, type TipoMedio } from '@/dominio/medios';
import { rutaSegura } from '../archivos';
import { enTransaccion, pool } from '../db';
import { ImagenInvalida, procesarFoto } from '../imagenes';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/medios';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import { marcaDeAgua } from './marca';
import { exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// Fotos y planos de una propiedad. Cada archivo se procesa al subirlo (WebP en 3 tamaños, sin GPS ni
// metadatos, con la marca de agua vigente) y queda en UPLOADS_DIR/propiedades/<id>/<al azar>/.
// La primera foto pasa a ser la portada; al borrarla, la toma la siguiente.

const SUBCARPETA = 'propiedades';
const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa foto.');
const publico = (m: repo.MedioArchivos): Medio => ({
  id: m.id,
  tipo: m.tipo,
  orden: m.orden,
  portada: m.portada,
  ancho: m.ancho,
  alto: m.alto,
  textoAlternativo: m.textoAlternativo,
  conMarcaAgua: m.conMarcaAgua,
  creadoEn: m.creadoEn,
});

export async function listar(u: Usuario, propiedadId: number): Promise<Medio[]> {
  exigir(u, 'propiedades.ver');
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  return (await repo.deLaPropiedad(db, propiedadId)).map(publico);
}

export async function subir(u: Usuario, propiedadId: number, d: { datos: Buffer; tipo: TipoMedio; textoAlternativo: string | null }, ip: string | null): Promise<Medio> {
  exigir(u, 'propiedades.editar');
  const db = pool();
  await exigirAcceso(db, u, propiedadId, 'propiedades.editar');
  if ((await repo.contar(db, propiedadId)).total >= MAX_MEDIOS) throw new ErrorApp(409, 'demasiadas_fotos', `La propiedad ya tiene ${MAX_MEDIOS} fotos y planos. Borrá alguno para subir otro.`);

  // Los planos no llevan marca de agua: se leen mejor y no son material que se copie para avisos.
  const marca = d.tipo === 'foto' ? await marcaDeAgua() : null;
  let foto;
  try {
    foto = await procesarFoto(d.datos, marca);
  } catch (e) {
    if (e instanceof ImagenInvalida) throw new ErrorApp(400, 'imagen_invalida', e.message);
    throw e;
  }

  const carpeta = path.posix.join(SUBCARPETA, String(propiedadId), randomUUID());
  const destino = (n: string) => rutaSegura(SUBCARPETA, path.posix.join(carpeta, n));
  await mkdir(path.dirname(destino('original.jpg')), { recursive: true });
  const variantes = {} as Record<Tamano, string>;
  try {
    await writeFile(destino('original.jpg'), foto.original, { flag: 'wx' });
    for (const t of Object.keys(TAMANOS) as Tamano[]) {
      await writeFile(destino(`${t}.webp`), foto.variantes[t], { flag: 'wx' });
      variantes[t] = path.posix.join(carpeta, `${t}.webp`);
    }
    const id = await enTransaccion(async (cx) => {
      // Bloqueo corto por propiedad: dos subidas a la vez no repiten orden ni portada.
      await repo.bloquearPropiedad(cx, propiedadId);
      const c = await repo.contar(cx, propiedadId);
      if (c.total >= MAX_MEDIOS) throw new ErrorApp(409, 'demasiadas_fotos', `La propiedad ya tiene ${MAX_MEDIOS} fotos y planos.`);
      const portadaActual = (await repo.deLaPropiedad(cx, propiedadId)).some((m) => m.portada);
      const id = await repo.crear(cx, {
        propiedadId,
        tipo: d.tipo,
        orden: c.maxOrden + 1,
        portada: d.tipo === 'foto' && !portadaActual,
        original: path.posix.join(carpeta, 'original.jpg'),
        variantes,
        ancho: foto.ancho,
        alto: foto.alto,
        textoAlternativo: d.textoAlternativo,
        conMarcaAgua: marca !== null,
        subidoPor: u.id,
      });
      await auditoria.registrar(cx, {
        usuarioId: u.id,
        accion: 'propiedades.foto_subida',
        entidad: 'propiedades',
        entidadId: propiedadId,
        detalle: { medioId: id, tipo: d.tipo, ancho: foto.ancho, alto: foto.alto, bytes: d.datos.length, marcaAgua: marca !== null },
        ip,
      });
      return id;
    });
    return publico((await repo.porId(db, id))!);
  } catch (e) {
    await rm(rutaSegura(SUBCARPETA, carpeta), { recursive: true, force: true }).catch(() => {});
    throw e;
  }
}

async function delaPropiedad(u: Usuario, propiedadId: number, medioId: number): Promise<repo.MedioArchivos> {
  exigir(u, 'propiedades.editar');
  const db = pool();
  await exigirAcceso(db, u, propiedadId, 'propiedades.editar');
  const m = await repo.porId(db, medioId);
  if (!m || m.propiedadId !== propiedadId) throw noExiste();
  return m;
}

/** Nuevo orden: la lista completa de ids de la propiedad (fotos y planos), en el orden deseado. */
export async function ordenar(u: Usuario, propiedadId: number, ids: number[], ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await exigirAcceso(pool(), u, propiedadId, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await repo.bloquearPropiedad(cx, propiedadId);
    const actuales = (await repo.deLaPropiedad(cx, propiedadId)).map((m) => m.id);
    if (ids.length !== actuales.length || new Set(ids).size !== ids.length || ids.some((x) => !actuales.includes(x))) {
      throw new ErrorApp(409, 'orden_desactualizado', 'Las fotos cambiaron mientras ordenabas. Recargá la página y probá de nuevo.');
    }
    await repo.fijarOrden(cx, propiedadId, ids);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.fotos_ordenadas', entidad: 'propiedades', entidadId: propiedadId, detalle: { ids }, ip });
  });
}

export async function editar(u: Usuario, propiedadId: number, medioId: number, d: { textoAlternativo?: string | null; portada?: true }, ip: string | null): Promise<void> {
  const m = await delaPropiedad(u, propiedadId, medioId);
  if (d.portada && m.tipo !== 'foto') throw new ErrorApp(400, 'portada_plano', 'La portada tiene que ser una foto, no un plano.');
  await enTransaccion(async (cx) => {
    await repo.bloquearPropiedad(cx, propiedadId);
    if (d.textoAlternativo !== undefined) await repo.fijarTexto(cx, medioId, d.textoAlternativo);
    if (d.portada) await repo.fijarPortada(cx, propiedadId, medioId);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.foto_editada', entidad: 'propiedades', entidadId: propiedadId, detalle: { medioId, ...d }, ip });
  });
}

export async function borrar(u: Usuario, propiedadId: number, medioId: number, ip: string | null): Promise<void> {
  const m = await delaPropiedad(u, propiedadId, medioId);
  await enTransaccion(async (cx) => {
    await repo.bloquearPropiedad(cx, propiedadId);
    await repo.borrar(cx, medioId);
    if (m.portada) {
      const siguiente = (await repo.deLaPropiedad(cx, propiedadId)).find((x) => x.tipo === 'foto');
      await repo.fijarPortada(cx, propiedadId, siguiente?.id ?? null);
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.foto_borrada', entidad: 'propiedades', entidadId: propiedadId, detalle: { medioId, tipo: m.tipo }, ip });
  });
  // Los archivos se borran después de confirmar en la base; si falla, quedan huérfanos pero no rotos.
  await rm(path.dirname(rutaSegura(SUBCARPETA, m.original)), { recursive: true, force: true }).catch(() => {});
}

// ── Archivos ──────────────────────────────────────────────────────────────────

async function leer(relativa: string): Promise<Buffer> {
  const b = await readFile(rutaSegura(SUBCARPETA, relativa)).catch(() => null);
  if (!b) throw noExiste();
  return b;
}

/** Variante o original para el backoffice: hay que poder ver la propiedad; el original, editarla. */
export async function archivo(u: Usuario, medioId: number, tamano: Tamano | 'original'): Promise<{ contenido: Buffer; mime: string }> {
  exigir(u, tamano === 'original' ? 'propiedades.editar' : 'propiedades.ver');
  const db = pool();
  const m = await repo.porId(db, medioId);
  if (!m) throw noExiste();
  try {
    await exigirAcceso(db, u, m.propiedadId, tamano === 'original' ? 'propiedades.editar' : undefined);
  } catch (e) {
    if (e instanceof ErrorApp && e.estado === 404) throw noExiste();
    throw e;
  }
  if (tamano === 'original') return { contenido: await leer(m.original), mime: 'image/jpeg' };
  return { contenido: await leer(m.variantes[tamano]), mime: 'image/webp' };
}

/** Variante para el portal, sin sesión: solo de propiedades visibles en el portal (las demás no existen para afuera). */
export async function archivoPublico(medioId: number, tamano: Tamano): Promise<{ contenido: Buffer; mime: string }> {
  const m = await repo.paraServir(pool(), medioId);
  if (!m || !(ESTADOS_PORTAL as readonly string[]).includes(m.estadoPropiedad)) throw noExiste();
  return { contenido: await leer(m.variantes[tamano]), mime: 'image/webp' };
}
