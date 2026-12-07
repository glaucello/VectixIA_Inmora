import 'server-only';
import sharp, { type Metadata, type Sharp } from 'sharp';
import { TAMANOS, type Tamano } from '@/dominio/medios';

// Procesamiento de fotos con sharp. Al recodificar, sharp no copia metadatos: se van el EXIF, el GPS
// del celular y los datos de la cámara. La orientación del EXIF se aplica antes (rotate()).

export class ImagenInvalida extends Error {}

const FORMATOS = new Set(['jpeg', 'png', 'webp', 'avif', 'tiff', 'gif', 'heif']);
const MAX_PIXELES = 80_000_000; // ~ 10.000 × 8.000: más que cualquier cámara de celular
sharp.cache(false);

export interface MarcaAgua {
  logo: Buffer;
  posicion: 'inferior_derecha' | 'inferior_izquierda' | 'centro';
  /** 10 a 90 */
  opacidad: number;
}

export interface FotoProcesada {
  original: Buffer;
  variantes: Record<Tamano, Buffer>;
  ancho: number;
  alto: number;
}

/** Logo con la opacidad pedida y el ancho indicado. */
async function logoPara(m: MarcaAgua, ancho: number): Promise<{ img: Buffer; ancho: number; alto: number }> {
  const alfa = Math.round((Math.min(90, Math.max(10, m.opacidad)) / 100) * 255);
  const { data, info } = await sharp(m.logo)
    .resize({ width: ancho, withoutEnlargement: false })
    .ensureAlpha()
    .composite([{ input: Buffer.from([255, 255, 255, alfa]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: 'dest-in' }])
    .png()
    .toBuffer({ resolveWithObject: true });
  return { img: data, ancho: info.width, alto: info.height };
}

async function conMarca(base: Sharp, ancho: number, alto: number, m: MarcaAgua): Promise<Sharp> {
  const l = await logoPara(m, Math.max(60, Math.round(ancho * (m.posicion === 'centro' ? 0.35 : 0.2))));
  if (l.ancho >= ancho || l.alto >= alto) return base; // foto diminuta: sin marca
  const margen = Math.round(Math.min(ancho, alto) * 0.03);
  const top = m.posicion === 'centro' ? Math.round((alto - l.alto) / 2) : alto - l.alto - margen;
  const left = m.posicion === 'centro' ? Math.round((ancho - l.ancho) / 2) : m.posicion === 'inferior_izquierda' ? margen : ancho - l.ancho - margen;
  return base.composite([{ input: l.img, top, left }]);
}

export async function procesarFoto(datos: Buffer, marca: MarcaAgua | null): Promise<FotoProcesada> {
  let meta: Metadata;
  try {
    meta = await sharp(datos, { limitInputPixels: MAX_PIXELES }).metadata();
  } catch {
    throw new ImagenInvalida('El archivo no es una imagen que se pueda leer (usá JPG, PNG o WebP).');
  }
  if (!meta.format || !FORMATOS.has(meta.format)) throw new ImagenInvalida('Formato de imagen no admitido (usá JPG, PNG o WebP).');
  if (!meta.width || !meta.height) throw new ImagenInvalida('La imagen no tiene medidas válidas.');
  if (meta.width < 300 || meta.height < 200) throw new ImagenInvalida('La imagen es muy chica: tiene que medir al menos 300 × 200 píxeles.');

  try {
    // Original privado: orientada y sin metadatos, en JPEG de alta calidad (sirve para reprocesar).
    const { data: original, info } = await sharp(datos, { limitInputPixels: MAX_PIXELES })
      .rotate()
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 92, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });

    const variantes = {} as Record<Tamano, Buffer>;
    for (const [tamano, maximo] of Object.entries(TAMANOS) as [Tamano, number][]) {
      const { data: escalada, info: med } = await sharp(original)
        .resize({ width: maximo, height: maximo, fit: 'inside', withoutEnlargement: true })
        .toBuffer({ resolveWithObject: true });
      let img = sharp(escalada);
      // La miniatura no lleva marca de agua: es chica y la tapa; la marca va en lo que se puede copiar.
      if (marca && tamano !== 'chica') img = await conMarca(img, med.width, med.height, marca);
      variantes[tamano] = await img.webp({ quality: tamano === 'chica' ? 72 : 80 }).toBuffer();
    }
    return { original, variantes, ancho: info.width, alto: info.height };
  } catch (e) {
    if (e instanceof ImagenInvalida) throw e;
    throw new ImagenInvalida('No pudimos procesar la imagen. Probá exportarla de nuevo como JPG.');
  }
}
