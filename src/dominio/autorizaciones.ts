import type { Moneda, Operacion } from './propiedades';

// Autorizaciones de venta o alquiler firmadas por el propietario (PLAN.md M3): exclusivas o no, con
// vencimiento. El worker avisa a 30, 15 y 5 días del vencimiento y la marca vencida al pasar la fecha.

export const ESTADOS_AUTORIZACION = ['vigente', 'vencida', 'renovada', 'revocada'] as const;
export type EstadoAutorizacion = (typeof ESTADOS_AUTORIZACION)[number];

export const NOMBRE_ESTADO_AUTORIZACION: Record<EstadoAutorizacion, string> = {
  vigente: 'Vigente',
  vencida: 'Vencida',
  renovada: 'Renovada',
  revocada: 'Revocada',
};

/** Días antes del vencimiento en que se avisa (de mayor a menor). */
export const AVISOS_AUTORIZACION = [30, 15, 5] as const;

/** Tamaño máximo del PDF de la autorización firmada. */
export const MAX_PDF_AUTORIZACION = 10 * 1024 * 1024;

export interface Autorizacion {
  id: number;
  operacion: Operacion;
  exclusiva: boolean;
  /** AAAA-MM-DD */
  desde: string;
  hasta: string;
  honorariosPct: number | null;
  honorariosMonto: number | null;
  honorariosMoneda: Moneda | null;
  conArchivo: boolean;
  estado: EstadoAutorizacion;
  cargadoPor: string | null;
  creadoEn: string;
}

/** Días entre dos fechas AAAA-MM-DD (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Tramo de aviso que corresponde a los días que faltan (30, 15, 5) o null si todavía no toca. */
export function tramoDeAviso(diasRestantes: number): number | null {
  if (diasRestantes < 0) return null;
  let tramo: number | null = null;
  for (const t of AVISOS_AUTORIZACION) if (diasRestantes <= t) tramo = t;
  return tramo;
}

/** "15/12/2026" a partir de "2026-12-15". */
export const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
};

/** Día siguiente a una fecha AAAA-MM-DD. */
export function diaSiguiente(iso: string): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
