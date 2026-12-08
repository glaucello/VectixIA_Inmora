// Tasación con análisis comparativo de mercado (ACM). Reglas puras: sin base ni archivos.
//
// Método: cada comparable se lleva a la moneda de la tasación (con el dólar MEP del día), se divide
// por su superficie cubierta y se le aplica el ajuste del tasador (+/- por ubicación, estado, piso,
// cochera, oferta vs. cierre…). Con los valores por m² ajustados se toman el primer cuartil, la
// mediana y el tercer cuartil, y se multiplican por la superficie de referencia de la propiedad.
// El tasador puede corregir los tres valores finales: el cálculo es una propuesta.

import type { Moneda } from './propiedades';

export const ESTADOS_TASACION = ['solicitada', 'agendada', 'realizada', 'informada', 'cancelada'] as const;
export type EstadoTasacion = (typeof ESTADOS_TASACION)[number];
export const NOMBRE_ESTADO_TASACION: Record<EstadoTasacion, string> = {
  solicitada: 'Solicitada',
  agendada: 'Agendada',
  realizada: 'Con valores',
  informada: 'Informada',
  cancelada: 'Cancelada',
};
/** Una tasación abierta impide agendar otra para la misma oportunidad. */
export const ESTADOS_TASACION_ABIERTOS: readonly EstadoTasacion[] = ['solicitada', 'agendada', 'realizada'];

export const OPERACIONES_TASACION = ['venta', 'alquiler'] as const;
export type OperacionTasacion = (typeof OPERACIONES_TASACION)[number];
export const NOMBRE_OPERACION_TASACION: Record<OperacionTasacion, string> = { venta: 'Venta', alquiler: 'Alquiler mensual' };

export const DURACIONES_TASACION = [30, 45, 60, 90, 120] as const;
/** Pocos comparables dan un rango poco confiable: se avisa, no se impide. */
export const MINIMO_COMPARABLES = 3;
export const MAX_COMPARABLES = 20;
export const AJUSTE_MAXIMO = 50;

export const FUENTE_CARTERA = 'Cartera propia';

/** Superficie con la que se tasa: cubierta más la mitad de la semicubierta; si no hay, la total. */
export function supReferencia(p: { supCubierta: number | null; supSemicubierta: number | null; supTotal: number | null }): number | null {
  if (p.supCubierta) return redondear2(p.supCubierta + (p.supSemicubierta ?? 0) / 2);
  return p.supTotal ? redondear2(p.supTotal) : null;
}

const redondear2 = (n: number) => Math.round(n * 100) / 100;

/** Percentil con interpolación lineal (0 a 1) sobre una lista ordenada. */
export function percentil(ordenados: number[], p: number): number {
  if (!ordenados.length) return NaN;
  const pos = (ordenados.length - 1) * p;
  const i = Math.floor(pos);
  const resto = pos - i;
  return i + 1 < ordenados.length ? ordenados[i]! + (ordenados[i + 1]! - ordenados[i]!) * resto : ordenados[i]!;
}

/** Valores redondos: dólares al millar, pesos a los cien mil (ventas) o al millar (alquileres). */
export function redondearValor(n: number, moneda: Moneda, operacion: OperacionTasacion): number {
  const paso = moneda === 'USD' ? (operacion === 'alquiler' ? 10 : 1000) : operacion === 'alquiler' ? 1000 : 100_000;
  return Math.round(n / paso) * paso;
}

export function convertir(precio: number, de: Moneda, a: Moneda, tipoCambio: number | null): number | null {
  if (de === a) return precio;
  if (!tipoCambio || tipoCambio <= 0) return null;
  return de === 'USD' ? precio * tipoCambio : precio / tipoCambio;
}

export interface ComparableAcm {
  id: number;
  precio: number;
  moneda: Moneda;
  supCubierta: number | null;
  ajustePct: number | null;
}

export interface FilaAcm {
  id: number;
  /** Precio llevado a la moneda de la tasación (null si falta el dólar). */
  precio: number | null;
  porM2: number | null;
  ajustado: number | null;
  /** Por qué no entra en el cálculo. */
  excluido: string | null;
}

export interface ResultadoAcm {
  filas: FilaAcm[];
  usados: number;
  porM2: { minimo: number; p25: number; mediana: number; p75: number; maximo: number } | null;
  /** Propuesta de valores (null si falta la superficie de referencia o no hay comparables útiles). */
  propuesta: { minimo: number; sugerido: number; maximo: number } | null;
  avisos: string[];
}

export function calcularAcm(
  comparables: ComparableAcm[],
  t: { moneda: Moneda; tipoCambio: number | null; supReferencia: number | null; operacion: OperacionTasacion },
): ResultadoAcm {
  const filas: FilaAcm[] = comparables.map((c) => {
    const precio = convertir(c.precio, c.moneda, t.moneda, t.tipoCambio);
    if (precio === null) return { id: c.id, precio: null, porM2: null, ajustado: null, excluido: 'Falta el dólar para convertir' };
    if (!c.supCubierta || c.supCubierta <= 0) return { id: c.id, precio, porM2: null, ajustado: null, excluido: 'Sin superficie cubierta' };
    const porM2 = precio / c.supCubierta;
    return { id: c.id, precio, porM2, ajustado: porM2 * (1 + (c.ajustePct ?? 0) / 100), excluido: null };
  });
  const valores = filas.flatMap((f) => (f.ajustado === null ? [] : [f.ajustado])).sort((a, b) => a - b);
  const avisos: string[] = [];
  if (valores.length > 0 && valores.length < MINIMO_COMPARABLES) avisos.push(`Con menos de ${MINIMO_COMPARABLES} comparables el rango es poco confiable.`);
  if (filas.some((f) => f.excluido)) avisos.push('Hay comparables que no entran en el cálculo (ver la columna m²).');
  if (!t.supReferencia) avisos.push('Falta la superficie de referencia: cargá la superficie cubierta de la propiedad.');
  if (!valores.length) return { filas, usados: 0, porM2: null, propuesta: null, avisos };
  const porM2 = { minimo: valores[0]!, p25: percentil(valores, 0.25), mediana: percentil(valores, 0.5), p75: percentil(valores, 0.75), maximo: valores[valores.length - 1]! };
  const r = (n: number) => redondearValor(n * t.supReferencia!, t.moneda, t.operacion);
  const propuesta = t.supReferencia ? { minimo: r(porM2.p25), sugerido: r(porM2.mediana), maximo: r(porM2.p75) } : null;
  return { filas, usados: valores.length, porM2, propuesta, avisos };
}

export function plata(n: number, moneda: Moneda): string {
  return `${moneda === 'USD' ? 'USD' : '$'} ${n.toLocaleString('es-AR', { maximumFractionDigits: n % 1 ? 2 : 0 })}`;
}

// ── Tipos que comparten servidor y pantallas ─────────────────────────────────

export interface Comparable {
  id: number;
  propiedadId: number | null;
  codigo: string | null;
  descripcion: string;
  fuente: string | null;
  direccion: string | null;
  supCubierta: number | null;
  precio: number;
  moneda: Moneda;
  esCierre: boolean;
  ajustePct: number | null;
}

/** Propiedad de la cartera que sirve de comparable (misma operación y tipo, misma zona). */
export interface Candidato {
  propiedadId: number;
  codigo: string;
  titulo: string;
  zona: string;
  supCubierta: number;
  precio: number;
  moneda: Moneda;
  esCierre: boolean;
  yaAgregado: boolean;
}

export interface InformeTasacion {
  id: number;
  version: number;
  creadoEn: string;
  generadoPor: string | null;
  tamano: number;
}

export interface TasacionResumen {
  id: number;
  estado: EstadoTasacion;
  operacion: OperacionTasacion;
  fechaVisita: string | null;
  finVisita: string | null;
  tasador: { id: number; nombre: string } | null;
  propiedad: { id: number; codigo: string };
  direccion: string;
  zona: string;
  propietario: { id: number; nombre: string } | null;
  oportunidadId: number | null;
  moneda: Moneda;
  valorSugerido: number | null;
}

export interface DetalleTasacion extends TasacionResumen {
  valorMinimo: number | null;
  valorMaximo: number | null;
  valorPretendido: number | null;
  supReferencia: number | null;
  tipoCambio: number | null;
  conclusiones: string | null;
  propiedadDatos: {
    tipo: string;
    ambientes: number | null;
    dormitorios: number | null;
    banos: number | null;
    cocheras: number | null;
    supCubierta: number | null;
    supSemicubierta: number | null;
    supTotal: number | null;
    antiguedad: number | null;
    conservacion: string | null;
    estado: string;
  };
  comparables: Comparable[];
  informes: InformeTasacion[];
  /** Dólar MEP vigente hoy (para convertir y como propuesta). */
  mepHoy: number | null;
  puede: { editar: boolean };
}

/** Para la agenda: la visita del tasador a la propiedad. */
export interface TasacionAgenda {
  id: number;
  inicio: string;
  fin: string;
  estado: EstadoTasacion;
  codigo: string;
  zona: string;
  direccion: string;
  propietario: string | null;
  tasador: { id: number; nombre: string };
}
