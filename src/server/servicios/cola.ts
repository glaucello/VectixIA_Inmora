import 'server-only';
import { enTransaccion, pool } from '../db';
import * as repo from '../repos/trabajos';
import type { Ejecutor } from '../repos/tipos';

// Cola de trabajos en MySQL (tabla trabajos): correos y, más adelante, imágenes, PDF y matching.
// Lo que el usuario no tiene por qué esperar se encola dentro de la misma transacción que lo origina
// (si la transacción se deshace, el trabajo tampoco existe) y lo procesa el worker (pnpm worker).

/** Error que no se arregla reintentando (datos inválidos, destinatario dado de baja…): falla de una. */
export class ErrorDefinitivo extends Error {}

export interface Manejador {
  ejecutar: (carga: unknown, t: { id: number; intento: number; ultimo: boolean }) => Promise<void>;
  /** Carga que queda guardada cuando el trabajo termina (bien o mal): sin datos sensibles como enlaces con token. */
  cargaFinal?: (carga: unknown) => unknown;
}

export interface Encolar {
  tipo: string;
  carga: unknown;
  /** Idempotencia: el mismo trabajo no se encola dos veces. */
  clave?: string;
  prioridad?: number;
  maxIntentos?: number;
  demoraSegundos?: number;
}

export const encolar = (ex: Ejecutor, d: Encolar) => repo.encolar(ex, d);

/** Espera antes del reintento n: 30 s, 1 min, 2 min, 4 min… hasta 1 h. */
export const esperaReintento = (intento: number) => Math.min(3600, 30 * 2 ** Math.max(0, intento - 1));

const MINUTOS_BLOQUEO = 5;

/**
 * Procesa un trabajo listo, si hay. Devuelve qué pasó (para el worker y las pruebas).
 * El trabajo se toma en una transacción corta; el manejador corre fuera de ella.
 */
export async function procesarUno(manejadores: Record<string, Manejador>): Promise<null | { id: number; tipo: string; resultado: 'hecho' | 'reintento' | 'fallido'; error?: string }> {
  const t = await enTransaccion((cx) => repo.tomar(cx, MINUTOS_BLOQUEO));
  if (!t) return null;
  const ultimo = t.intentos >= t.max_intentos;
  const manejador = manejadores[t.tipo];
  try {
    if (!manejador) throw new ErrorDefinitivo(`No hay manejador para el tipo "${t.tipo}".`);
    await manejador.ejecutar(t.carga, { id: t.id, intento: t.intentos, ultimo });
    await repo.completar(pool(), t.id, manejador.cargaFinal?.(t.carga));
    return { id: t.id, tipo: t.tipo, resultado: 'hecho' };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    const definitivo = e instanceof ErrorDefinitivo || ultimo;
    await repo.fallar(pool(), t.id, error, definitivo ? null : esperaReintento(t.intentos), definitivo ? manejador?.cargaFinal?.(t.carga) : undefined);
    return { id: t.id, tipo: t.tipo, resultado: definitivo ? 'fallido' : 'reintento', error };
  }
}

export const rescatarVencidos = () => repo.rescatarVencidos(pool());
