import 'server-only';
import { inflateRawSync } from 'node:zlib';

// Lectura de planillas sin dependencias externas: CSV (coma, punto y coma o tabulador; UTF-8 o
// Windows-1252, como lo guarda Excel en Windows) y la primera hoja de un .xlsx (un ZIP con XML).
// Solo se leen valores de celdas: nada de fórmulas, macros ni vínculos externos.

export const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DESCOMPRIMIDO = 60 * 1024 * 1024;
export const MAX_FILAS = 2000;

export class ErrorArchivo extends Error {}

/** Filas de celdas como texto (la primera es el encabezado). */
export type Tabla = string[][];

export function leerPlanilla(nombre: string, datos: Buffer): Tabla {
  if (datos.length === 0) throw new ErrorArchivo('El archivo está vacío.');
  if (datos.length > MAX_BYTES) throw new ErrorArchivo('El archivo supera los 10 MB.');
  const esZip = datos[0] === 0x50 && datos[1] === 0x4b;
  if (/\.xlsx$/i.test(nombre) || esZip) {
    if (!esZip) throw new ErrorArchivo('El archivo no es un Excel válido (.xlsx).');
    return limpiar(leerXlsx(datos));
  }
  if (/\.xls$/i.test(nombre)) throw new ErrorArchivo('El formato .xls (Excel 97-2003) no se puede leer. Guardalo como .xlsx o .csv.');
  return limpiar(leerCsv(decodificar(datos)));
}

/** Sin filas vacías al final ni espacios sobrantes. */
function limpiar(t: Tabla): Tabla {
  const r = t.map((f) => f.map((c) => c.replace(/ /g, ' ').trim()));
  while (r.length && r[r.length - 1]!.every((c) => c === '')) r.pop();
  return r.filter((f, i) => i === 0 || f.some((c) => c !== ''));
}

// ── CSV ───────────────────────────────────────────────────────────────────────

function decodificar(b: Buffer): string {
  let texto: string;
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    // Excel en Windows guarda los CSV en Windows-1252 ("Baños" llega con bytes sueltos).
    texto = new TextDecoder('windows-1252').decode(b);
  }
  return texto.replace(/^﻿/, '');
}

function separadorDe(linea: string): string {
  const cuenta = (s: string) => {
    let n = 0;
    let comillas = false;
    for (const c of linea) {
      if (c === '"') comillas = !comillas;
      else if (c === s && !comillas) n++;
    }
    return n;
  };
  return [';', ',', '\t'].map((s) => [s, cuenta(s)] as const).sort((a, b) => b[1] - a[1])[0]![0];
}

export function leerCsv(texto: string): Tabla {
  const sep = separadorDe(texto.split(/\r?\n/, 1)[0] ?? '');
  const filas: Tabla = [];
  let fila: string[] = [];
  let celda = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (comillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          celda += '"';
          i++;
        } else comillas = false;
      } else celda += c;
    } else if (c === '"' && celda === '') comillas = true;
    else if (c === sep) {
      fila.push(celda);
      celda = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = '';
      if (filas.length > MAX_FILAS + 1) throw new ErrorArchivo(`El archivo tiene más de ${MAX_FILAS} filas. Dividilo en partes.`);
    } else celda += c;
  }
  if (celda !== '' || fila.length) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas;
}

// ── XLSX ──────────────────────────────────────────────────────────────────────

/** Entradas de un ZIP leyendo el directorio central (no confía en los encabezados locales). */
function entradasZip(b: Buffer): Map<string, () => Buffer> {
  let fin = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new ErrorArchivo('El archivo no es un Excel válido (.xlsx).');
  const cantidad = b.readUInt16LE(fin + 10);
  let p = b.readUInt32LE(fin + 16);
  const m = new Map<string, () => Buffer>();
  let total = 0;
  for (let k = 0; k < cantidad; k++) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== 0x02014b50) throw new ErrorArchivo('El Excel está dañado.');
    const metodo = b.readUInt16LE(p + 10);
    const comprimido = b.readUInt32LE(p + 20);
    const tamano = b.readUInt32LE(p + 24);
    const largoNombre = b.readUInt16LE(p + 28);
    const largoExtra = b.readUInt16LE(p + 30);
    const largoComentario = b.readUInt16LE(p + 32);
    const local = b.readUInt32LE(p + 42);
    const nombre = b.toString('utf8', p + 46, p + 46 + largoNombre);
    total += tamano;
    if (total > MAX_DESCOMPRIMIDO) throw new ErrorArchivo('El Excel es demasiado grande una vez descomprimido.');
    m.set(nombre, () => {
      if (b.readUInt32LE(local) !== 0x04034b50) throw new ErrorArchivo('El Excel está dañado.');
      const inicio = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
      const crudo = b.subarray(inicio, inicio + comprimido);
      if (metodo === 0) return crudo;
      if (metodo === 8) return inflateRawSync(crudo, { maxOutputLength: Math.max(1, Math.min(MAX_DESCOMPRIMIDO, tamano || MAX_DESCOMPRIMIDO)) });
      throw new ErrorArchivo('El Excel usa una compresión que no se puede leer. Guardalo de nuevo como .xlsx o .csv.');
    });
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return m;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const xmlTexto = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTIDADES[e.toLowerCase()]!,
  );
/** Texto de un nodo de texto enriquecido: concatena todos sus <t>. */
const textos = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((x) => xmlTexto(x[1]!)).join('');

function columna(ref: string): number {
  let n = 0;
  for (const c of ref.replace(/\d+$/, '')) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

export function leerXlsx(b: Buffer): Tabla {
  const zip = entradasZip(b);
  const leer = (n: string) => zip.get(n)?.().toString('utf8');

  // Primera hoja según el libro (no siempre se llama sheet1.xml).
  const libro = leer('xl/workbook.xml');
  const rels = leer('xl/_rels/workbook.xml.rels');
  if (!libro || !rels) throw new ErrorArchivo('El archivo no es un Excel válido (.xlsx).');
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(libro)?.[1];
  const destino = rid && new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels)?.[1];
  const ruta = destino ? (destino.startsWith('/') ? destino.slice(1) : `xl/${destino.replace(/^\.\//, '')}`) : 'xl/worksheets/sheet1.xml';
  const hoja = leer(ruta);
  if (!hoja) throw new ErrorArchivo('No encontramos la primera hoja del Excel.');

  const compartidos = [...(leer('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((x) => textos(x[1]!));
  const filas: Tabla = [];
  for (const f of hoja.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const nro = Number(/\br="(\d+)"/.exec(f[1]!)?.[1] ?? filas.length + 1);
    if (nro > MAX_FILAS + 1) throw new ErrorArchivo(`El archivo tiene más de ${MAX_FILAS} filas. Dividilo en partes.`);
    const fila: string[] = [];
    for (const c of f[2]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const atr = c[1]!;
      const ref = /\br="([A-Z]+\d+)"/.exec(atr)?.[1];
      const tipo = /\bt="(\w+)"/.exec(atr)?.[1];
      const cuerpo = c[2] ?? '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(cuerpo)?.[1];
      let valor = '';
      if (tipo === 's') valor = compartidos[Number(v)] ?? '';
      else if (tipo === 'inlineStr') valor = textos(cuerpo);
      else if (tipo === 'b') valor = v === '1' ? 'sí' : 'no';
      else if (v !== undefined) valor = xmlTexto(v);
      fila[ref ? columna(ref) : fila.length] = valor;
    }
    while (filas.length < nro - 1) filas.push([]);
    filas.push(Array.from(fila, (x) => x ?? ''));
  }
  return filas;
}
