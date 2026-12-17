import 'server-only';
import { enArgentina } from '@/dominio/cotizaciones';
import {
  completarSerie,
  DIAS_EVENTOS,
  DIAS_PERIODO,
  rangoDia,
  sumarDias,
  tasaConsulta,
  ultimosDias,
  type Dia,
  type Totales,
} from '@/dominio/estadisticas';
import { enTransaccion, pool } from '../db';
import * as repo from '../repos/estadisticas';
import { exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// Estadísticas diarias de las propiedades en el sitio. El worker consolida; la ficha y el panel leen.

const hoyAr = (ahora: Date) => enArgentina(ahora).fecha;

/**
 * Rehace los últimos `dias` días de Argentina (hoy incluido). Cada día va en su propia transacción:
 * si algo falla a la mitad, lo ya hecho queda bien. Devuelve cuántas filas quedaron.
 */
export async function consolidar(dias: number, ahora = new Date()): Promise<number> {
  let filas = 0;
  for (const fecha of ultimosDias(hoyAr(ahora), dias)) {
    const { desde, hasta } = rangoDia(fecha);
    filas += await enTransaccion((cx) => repo.consolidarDia(cx, fecha, desde, hasta));
  }
  return filas;
}

/** Eventos crudos de más de DIAS_EVENTOS: se borran de a tandas (lo consolidado no se toca). */
export async function purgarEventos(ahora = new Date()): Promise<number> {
  const antes = rangoDia(sumarDias(hoyAr(ahora), -DIAS_EVENTOS)).desde;
  let total = 0;
  for (let n = -1; n !== 0 && total < 100_000; total += n) n = await repo.purgarEventos(pool(), antes);
  return total;
}

export interface Rendimiento {
  desde: string;
  hasta: string;
  dias: Dia[];
  actual: Totales;
  anterior: Totales;
  tasa: number | null;
}

/** Los últimos 30 días de una propiedad contra los 30 anteriores, para la ficha del panel. */
export async function rendimiento(u: Usuario, propiedadId: number, ahora = new Date()): Promise<Rendimiento> {
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  return rendimientoDe(propiedadId, ahora);
}

/** Lo mismo sin controlar permisos: lo usa el portal del propietario, que ya verificó que es titular. */
export async function rendimientoDe(propiedadId: number, ahora = new Date()): Promise<Rendimiento> {
  const db = pool();
  const hasta = hoyAr(ahora);
  const desde = sumarDias(hasta, -(DIAS_PERIODO - 1));
  const [filas, anterior] = await Promise.all([
    repo.serie(db, propiedadId, desde, hasta),
    repo.totales(db, propiedadId, sumarDias(desde, -DIAS_PERIODO), sumarDias(desde, -1)),
  ]);
  const dias = completarSerie(filas, ultimosDias(hasta, DIAS_PERIODO));
  const actual = await repo.totales(db, propiedadId, desde, hasta);
  return { desde, hasta, dias, actual, anterior, tasa: tasaConsulta(actual.consultas, actual.vistas) };
}

/** Las más vistas de la cartera en los últimos 30 días (solo para quien ve reportes). */
export async function masVistas(limite = 8, ahora = new Date()): Promise<{ desde: string; hasta: string; filas: repo.FilaCartera[] }> {
  const hasta = hoyAr(ahora);
  const desde = sumarDias(hasta, -(DIAS_PERIODO - 1));
  return { desde, hasta, filas: await repo.masVistas(pool(), desde, hasta, limite) };
}
