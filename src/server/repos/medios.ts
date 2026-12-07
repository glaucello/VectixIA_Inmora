import 'server-only';
import type { Medio, Tamano, TipoMedio } from '@/dominio/medios';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

interface Fila {
  id: number;
  propiedad_id: number;
  tipo: TipoMedio;
  orden: number;
  portada: number;
  archivo_original: string;
  variantes: Record<Tamano, string> | string | null;
  ancho: number | null;
  alto: number | null;
  texto_alternativo: string | null;
  con_marca_agua: number;
  creado_en: string;
}
export type MedioArchivos = Medio & { propiedadId: number; original: string; variantes: Record<Tamano, string> };

const columnas = (a = '') =>
  ['id', 'propiedad_id', 'tipo', 'orden', 'portada', 'archivo_original', 'variantes', 'ancho', 'alto', 'texto_alternativo', 'con_marca_agua']
    .map((c) => `${a}${c}`)
    .concat(`DATE_FORMAT(${a}creado_en, '%Y-%m-%dT%H:%i:%s.%fZ') AS creado_en`)
    .join(', ');
const COLUMNAS = columnas();

const aMedio = (f: Fila): MedioArchivos => ({
  id: f.id,
  propiedadId: f.propiedad_id,
  tipo: f.tipo,
  orden: f.orden,
  portada: f.portada === 1,
  ancho: f.ancho,
  alto: f.alto,
  textoAlternativo: f.texto_alternativo,
  conMarcaAgua: f.con_marca_agua === 1,
  creadoEn: f.creado_en,
  original: f.archivo_original,
  variantes: (typeof f.variantes === 'string' ? JSON.parse(f.variantes) : f.variantes) ?? {},
});

export async function deLaPropiedad(ex: Ejecutor, propiedadId: number): Promise<MedioArchivos[]> {
  const r = await filas<Fila>(ex, `SELECT ${COLUMNAS} FROM propiedad_medios WHERE propiedad_id = ? AND estado = 'lista' ORDER BY tipo, orden, id`, [propiedadId]);
  return r.map(aMedio);
}

export async function porId(ex: Ejecutor, id: number): Promise<MedioArchivos | null> {
  const r = await fila<Fila>(ex, `SELECT ${COLUMNAS} FROM propiedad_medios WHERE id = ? AND estado = 'lista'`, [id]);
  return r && aMedio(r);
}

/** Para servir el archivo: el medio y el estado de su propiedad (el portal solo muestra las publicadas). */
export async function paraServir(ex: Ejecutor, id: number): Promise<(MedioArchivos & { estadoPropiedad: string }) | null> {
  const r = await fila<Fila & { estado_propiedad: string }>(
    ex,
    `SELECT ${columnas('m.')}, p.estado AS estado_propiedad
       FROM propiedad_medios m JOIN propiedades p ON p.id = m.propiedad_id
      WHERE m.id = ? AND m.estado = 'lista' AND p.eliminado_en IS NULL`,
    [id],
  );
  return r && { ...aMedio(r), estadoPropiedad: r.estado_propiedad };
}

export async function contar(ex: Ejecutor, propiedadId: number): Promise<{ total: number; maxOrden: number; portadas: number }> {
  const r = await fila<{ total: number; max_orden: number | null; portadas: number | null }>(
    ex,
    "SELECT COUNT(*) AS total, MAX(orden) AS max_orden, SUM(portada) AS portadas FROM propiedad_medios WHERE propiedad_id = ? AND estado = 'lista'",
    [propiedadId],
  );
  return { total: Number(r?.total ?? 0), maxOrden: Number(r?.max_orden ?? 0), portadas: Number(r?.portadas ?? 0) };
}

export async function crear(
  ex: Ejecutor,
  d: { propiedadId: number; tipo: TipoMedio; orden: number; portada: boolean; original: string; variantes: Record<Tamano, string>; ancho: number; alto: number; textoAlternativo: string | null; conMarcaAgua: boolean; subidoPor: number },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO propiedad_medios (propiedad_id, tipo, orden, portada, archivo_original, variantes, ancho, alto, texto_alternativo, con_marca_agua, estado, subido_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'lista', ?)`,
    [d.propiedadId, d.tipo, d.orden, d.portada ? 1 : 0, d.original, JSON.stringify(d.variantes), d.ancho, d.alto, d.textoAlternativo, d.conMarcaAgua ? 1 : 0, d.subidoPor],
  );
  return r.insertId;
}

export async function bloquearPropiedad(ex: Ejecutor, propiedadId: number): Promise<void> {
  await ejecutar(ex, 'SELECT id FROM propiedades WHERE id = ? FOR UPDATE', [propiedadId]);
}

export async function fijarOrden(ex: Ejecutor, propiedadId: number, ids: number[]): Promise<void> {
  for (const [i, id] of ids.entries()) await ejecutar(ex, 'UPDATE propiedad_medios SET orden = ? WHERE id = ? AND propiedad_id = ?', [i + 1, id, propiedadId]);
}

export async function fijarPortada(ex: Ejecutor, propiedadId: number, id: number | null): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedad_medios SET portada = 0 WHERE propiedad_id = ? AND portada = 1', [propiedadId]);
  if (id) await ejecutar(ex, 'UPDATE propiedad_medios SET portada = 1 WHERE id = ? AND propiedad_id = ?', [id, propiedadId]);
}

export async function fijarTexto(ex: Ejecutor, id: number, texto: string | null): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedad_medios SET texto_alternativo = ? WHERE id = ?', [texto, id]);
}

export async function borrar(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'DELETE FROM propiedad_medios WHERE id = ?', [id]);
}
