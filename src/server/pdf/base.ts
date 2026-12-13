import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Tema } from '@/dominio/tema';
import { rutaSegura } from '../archivos';

// Lo común a los PDF con la marca aplicada: medidas, fuentes del manual (public/fonts) y logo.

export const MM = 72 / 25.4;

const publico = (...partes: string[]) => path.join(/* turbopackIgnore: true */ process.cwd(), 'public', ...partes);

export interface Fuentes {
  titulo: string;
  tituloSemi: string;
  texto: string;
  textoSemi: string;
}

/** Rutas de las fuentes de la marca; si falta alguna, las estándar del PDF. */
function fuentes(tema: Tema): Fuentes {
  const de = (clave: string) => tema.fuentes.find((f) => f.clave === clave) ?? tema.fuentes[0];
  const t = de(tema.marca.fuenteTitulos);
  const x = de(tema.marca.fuenteTexto);
  const ruta = (archivo: string | undefined) => (archivo && /^[\w.-]+\.ttf$/.test(archivo) ? publico('fonts', archivo) : null);
  return {
    titulo: ruta(t?.negrita) ?? 'Helvetica-Bold',
    tituloSemi: ruta(t?.semi) ?? 'Helvetica-Bold',
    texto: ruta(x?.regular) ?? 'Helvetica',
    textoSemi: ruta(x?.semi) ?? 'Helvetica-Bold',
  };
}

/** Registra las fuentes de la marca en el documento y devuelve cómo pedir cada una. */
export function registrarFuentes(doc: PDFKit.PDFDocument, tema: Tema): (k: keyof Fuentes) => string {
  const f = fuentes(tema);
  for (const [nombre, archivo] of Object.entries(f)) if (archivo.endsWith('.ttf')) doc.registerFont(nombre, archivo);
  return (k) => (f[k].endsWith('.ttf') ? k : f[k]);
}

/** Junta el documento en memoria. Llamarla antes de escribir; se resuelve después de `doc.end()`. */
export function aBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  const partes: Buffer[] = [];
  doc.on('data', (b: Buffer) => partes.push(b));
  return new Promise<Buffer>((ok, mal) => {
    doc.on('end', () => ok(Buffer.concat(partes)));
    doc.on('error', mal);
  });
}

/** Logo propio si es PNG o JPG (pdfkit no lee otros); si no, el de VectixIA. */
export async function logoParaPdf(tema: Tema): Promise<Buffer | null> {
  if (tema.logos.principal && /\.(png|jpe?g)$/i.test(tema.logos.principal)) {
    const propio = await readFile(rutaSegura('marca', tema.logos.principal)).catch(() => null);
    if (propio) return propio;
  }
  return readFile(publico('marca', 'logo-horizontal-transparente.png')).catch(() => null);
}
