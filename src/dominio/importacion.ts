// Importación de cartera: plantilla propia, encabezados flexibles y conversión de cada celda.
// Puro: lo usan el servidor (validación), la pantalla (ayuda de columnas) y las pruebas.
import { slug } from './maestros';
import type { Moneda, Operacion } from './propiedades';

export interface Columna {
  clave: string;
  titulo: string;
  ayuda: string;
  ejemplo: string;
  obligatoria?: boolean;
  /** Otros nombres con que suele venir en planillas propias. */
  alias?: string[];
}

export const COLUMNAS: Columna[] = [
  { clave: 'tipo', titulo: 'Tipo', ayuda: 'Como en Maestros: Departamento, Casa, PH, Terreno / Lote…', ejemplo: 'Departamento', obligatoria: true, alias: ['tipo de propiedad', 'tipo propiedad'] },
  { clave: 'ubicacion', titulo: 'Ubicación', ayuda: 'Barrio o localidad. Si el nombre se repite en el país, agregá el partido o la provincia: "Centro, La Plata".', ejemplo: 'Palermo, CABA', obligatoria: true, alias: ['barrio', 'localidad', 'zona'] },
  { clave: 'calle', titulo: 'Calle', ayuda: 'Privada: no se muestra en el portal.', ejemplo: 'Gorriti', alias: ['direccion', 'domicilio'] },
  { clave: 'altura', titulo: 'Altura', ayuda: '', ejemplo: '4500', alias: ['numero', 'nro', 'altura calle'] },
  { clave: 'piso', titulo: 'Piso', ayuda: '', ejemplo: '3' },
  { clave: 'depto', titulo: 'Depto', ayuda: '', ejemplo: 'B', alias: ['departamento unidad', 'unidad', 'dpto'] },
  { clave: 'codigo_postal', titulo: 'Código postal', ayuda: '', ejemplo: 'C1414', alias: ['cp'] },
  { clave: 'precio_venta', titulo: 'Precio venta', ayuda: 'Vacío = no se vende. "consultar" = en venta sin precio a la vista.', ejemplo: '145000', alias: ['venta', 'precio'] },
  { clave: 'moneda_venta', titulo: 'Moneda venta', ayuda: 'USD o ARS (por defecto USD).', ejemplo: 'USD' },
  { clave: 'precio_alquiler', titulo: 'Precio alquiler', ayuda: 'Por mes. Vacío = no se alquila.', ejemplo: '', alias: ['alquiler'] },
  { clave: 'moneda_alquiler', titulo: 'Moneda alquiler', ayuda: 'USD o ARS (por defecto ARS).', ejemplo: '' },
  { clave: 'precio_temporario', titulo: 'Precio temporario', ayuda: 'Por día. Vacío = no es temporario.', ejemplo: '', alias: ['temporario', 'alquiler temporario'] },
  { clave: 'moneda_temporario', titulo: 'Moneda temporario', ayuda: 'USD o ARS (por defecto USD).', ejemplo: '' },
  { clave: 'titulo', titulo: 'Título', ayuda: 'Opcional: si falta se arma solo.', ejemplo: 'Luminoso 3 ambientes con balcón' },
  { clave: 'descripcion', titulo: 'Descripción', ayuda: '', ejemplo: 'A metros de Plaza Serrano…' },
  { clave: 'ambientes', titulo: 'Ambientes', ayuda: '', ejemplo: '3', alias: ['amb'] },
  { clave: 'dormitorios', titulo: 'Dormitorios', ayuda: '', ejemplo: '2', alias: ['dorm', 'habitaciones'] },
  { clave: 'banos', titulo: 'Baños', ayuda: '', ejemplo: '1' },
  { clave: 'toilettes', titulo: 'Toilettes', ayuda: '', ejemplo: '', alias: ['toilette'] },
  { clave: 'cocheras', titulo: 'Cocheras', ayuda: '', ejemplo: '1', alias: ['cochera', 'garage'] },
  { clave: 'sup_total', titulo: 'Sup. total', ayuda: 'm²', ejemplo: '72', alias: ['superficie total', 'm2 totales', 'm2 total'] },
  { clave: 'sup_cubierta', titulo: 'Sup. cubierta', ayuda: 'm²', ejemplo: '65', alias: ['superficie cubierta', 'm2 cubiertos'] },
  { clave: 'sup_semicubierta', titulo: 'Sup. semicubierta', ayuda: 'm²', ejemplo: '', alias: ['superficie semicubierta'] },
  { clave: 'sup_terreno', titulo: 'Sup. terreno', ayuda: 'm²', ejemplo: '', alias: ['superficie terreno', 'm2 terreno'] },
  { clave: 'antiguedad', titulo: 'Antigüedad', ayuda: 'Años, o "a estrenar".', ejemplo: '15', alias: ['antiguedad anios'] },
  { clave: 'expensas', titulo: 'Expensas', ayuda: '', ejemplo: '85000' },
  { clave: 'moneda_expensas', titulo: 'Moneda expensas', ayuda: 'Por defecto ARS.', ejemplo: 'ARS' },
  { clave: 'caracteristicas', titulo: 'Características', ayuda: 'Separadas por coma o "|", como en Maestros: Balcón, Parrilla…', ejemplo: 'Balcón | Lavadero', alias: ['amenities', 'comodidades'] },
  { clave: 'captador', titulo: 'Captador', ayuda: 'Correo o nombre de alguien del equipo. Vacío = quien importa.', ejemplo: '', alias: ['agente', 'captador email', 'email captador'] },
  { clave: 'estado', titulo: 'Estado', ayuda: '"borrador" (por defecto) o "activa" (pide permiso de publicación).', ejemplo: 'borrador' },
];

/** "Sup. Total (m²)" → "sup_total": encabezado normalizado para comparar. */
export const normalizarEncabezado = (s: string) =>
  slug(s.replace(/\(.*?\)/g, ''))
    .replace(/-/g, '_')
    .replace(/_m2$/, '');

/** Índice de cada columna conocida en el encabezado del archivo, y los encabezados que no se reconocieron. */
export function mapearEncabezados(encabezado: string[]): { indices: Partial<Record<string, number>>; desconocidos: string[]; faltantes: string[] } {
  const buscar = new Map<string, string>();
  for (const c of COLUMNAS) {
    buscar.set(c.clave, c.clave);
    buscar.set(normalizarEncabezado(c.titulo), c.clave);
    for (const a of c.alias ?? []) buscar.set(normalizarEncabezado(a), c.clave);
  }
  const indices: Partial<Record<string, number>> = {};
  const desconocidos: string[] = [];
  encabezado.forEach((h, i) => {
    if (!h.trim()) return;
    const clave = buscar.get(normalizarEncabezado(h));
    if (clave && indices[clave] === undefined) indices[clave] = i;
    else desconocidos.push(h);
  });
  const faltantes = COLUMNAS.filter((c) => c.obligatoria && indices[c.clave] === undefined).map((c) => c.titulo);
  return { indices, desconocidos, faltantes };
}

/**
 * Número escrito a la argentina o a la inglesa: "145.000", "145000", "1.250,50", "1250.5", "USD 120.000".
 * Devuelve null si está vacío y NaN si no se entiende.
 */
export function leerNumero(texto: string): number | null {
  const t = texto.replace(/\s|u\$s|us\$|usd|ars|\$|m²|m2/gi, '');
  if (!t) return null;
  if (!/^-?[\d.,]+$/.test(t)) return NaN;
  const comas = (t.match(/,/g) ?? []).length;
  const puntos = (t.match(/\./g) ?? []).length;
  let limpio: string;
  // Con los dos signos, el último es el decimal. Con uno solo: si se repite, separa miles; la coma
  // sola es decimal (uso argentino); el punto solo seguido de 3 cifras separa miles ("145.000").
  if (comas && puntos) limpio = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (comas) limpio = comas > 1 ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (puntos > 1 || /\.\d{3}$/.test(t)) limpio = t.replace(/\./g, '');
  else limpio = t;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : NaN;
}

/** Texto normalizado para comparar ("Dólares" → "dolares"); vacío queda vacío (slug devolvería "sin-nombre"). */
export const claveTexto = (s: string) => (s.trim() ? slug(s) : '');

export function leerMoneda(texto: string, porDefecto: Moneda): Moneda | null {
  const t = claveTexto(texto);
  if (!t) return porDefecto;
  if (['usd', 'u-s', 'us', 'dolares', 'dolar', 'u-s-s', 'uss'].includes(t)) return 'USD';
  if (['ars', 'pesos', 'peso', 'arg'].includes(t)) return 'ARS';
  return null;
}

export function leerSiNo(texto: string): boolean | null {
  const t = claveTexto(texto);
  if (!t) return null;
  if (['si', 's', 'x', '1', 'true', 'verdadero', 'yes'].includes(t)) return true;
  if (['no', 'n', '0', 'false', 'falso'].includes(t)) return false;
  return null;
}

export const OPERACION_DE_COLUMNA: [string, string, Operacion, Moneda][] = [
  ['precio_venta', 'moneda_venta', 'venta', 'USD'],
  ['precio_alquiler', 'moneda_alquiler', 'alquiler', 'ARS'],
  ['precio_temporario', 'moneda_temporario', 'alquiler_temporario', 'USD'],
];

/** Plantilla CSV (punto y coma y BOM: Excel en español la abre directo, con acentos). */
export function plantillaCsv(): string {
  const celda = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return `﻿${[COLUMNAS.map((c) => celda(c.titulo)).join(';'), COLUMNAS.map((c) => celda(c.ejemplo)).join(';')].join('\r\n')}\r\n`;
}

export type EstadoImportacion = 'validando' | 'con_errores' | 'lista' | 'importando' | 'terminada' | 'cancelada';
export type EstadoFila = 'ok' | 'error' | 'advertencia' | 'importada' | 'omitida';

export const NOMBRE_ESTADO_IMPORTACION: Record<EstadoImportacion, string> = {
  validando: 'Validando',
  con_errores: 'Con errores',
  lista: 'Lista para importar',
  importando: 'Importando',
  terminada: 'Terminada',
  cancelada: 'Cancelada',
};

export interface Importacion {
  id: number;
  archivo: string;
  estado: EstadoImportacion;
  total: number;
  ok: number;
  errores: number;
  advertencias: number;
  importadas: number;
  creadoPor: string | null;
  creadoEn: string;
  terminadoEn: string | null;
}

export interface FilaImportacion {
  fila: number;
  estado: EstadoFila;
  resumen: string;
  errores: string[];
  advertencias: string[];
  propiedadId: number | null;
  codigo: string | null;
}
