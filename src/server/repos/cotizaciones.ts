import 'server-only';
import type { Cotizacion, LecturaMep } from '@/dominio/cotizaciones';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

interface Fila {
  id: number;
  tipo: Cotizacion['tipo'];
  tasa: string;
  fecha: string;
  fuente: string;
  automatico: number;
  cargado_por: string | null;
  creado_en: string;
}

const COLUMNAS = `t.id, t.tipo, t.tasa, DATE_FORMAT(t.vigente_desde, '%Y-%m-%d') AS fecha, t.fuente, t.automatico,
  u.nombre AS cargado_por, DATE_FORMAT(t.creado_en, '%Y-%m-%dT%H:%i:%sZ') AS creado_en`;
const DESDE = 'FROM tipos_cambio t LEFT JOIN usuarios u ON u.id = t.cargado_por';

const aCotizacion = (x: Fila): Cotizacion => ({
  id: x.id,
  tipo: x.tipo,
  tasa: Number(x.tasa),
  fecha: x.fecha,
  fuente: x.fuente,
  automatico: x.automatico === 1,
  cargadoPor: x.cargado_por,
  creadoEn: x.creado_en,
});

/** Las más recientes (para la pantalla), la manual primero si el mismo día hay las dos. */
export async function ultimas(ex: Ejecutor, limite: number): Promise<Cotizacion[]> {
  const r = await filas<Fila>(ex, `SELECT ${COLUMNAS} ${DESDE} WHERE t.tipo = 'mep' ORDER BY t.vigente_desde DESC, t.automatico ASC LIMIT ${Math.min(200, Math.max(1, limite))}`);
  return r.map(aCotizacion);
}

/** La que rige en una fecha: la del último día con dato; si ese día hay una manual, manda la manual. */
export async function vigente(ex: Ejecutor, fecha: string): Promise<Cotizacion | null> {
  const r = await fila<Fila>(ex, `SELECT ${COLUMNAS} ${DESDE} WHERE t.tipo = 'mep' AND t.vigente_desde <= ? ORDER BY t.vigente_desde DESC, t.automatico ASC LIMIT 1`, [fecha]);
  return r && aCotizacion(r);
}

export async function cantidadAutomaticas(ex: Ejecutor): Promise<number> {
  const r = await fila<{ n: number }>(ex, "SELECT COUNT(*) AS n FROM tipos_cambio WHERE tipo = 'mep' AND automatico = 1");
  return Number(r?.n ?? 0);
}

/** Cotización automática del día: si ya había una (otra fuente o una corrida anterior), se reemplaza. */
export async function guardarAutomatica(ex: Ejecutor, l: LecturaMep): Promise<void> {
  await ejecutar(
    ex,
    `INSERT INTO tipos_cambio (tipo, tasa, vigente_desde, fuente, automatico) VALUES ('mep', ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE tasa = VALUES(tasa), fuente = VALUES(fuente)`,
    [l.tasa, l.fecha, l.fuente],
  );
}

/** Histórico inicial: no pisa lo que ya hubiera. Devuelve cuántas filas agregó. */
export async function guardarHistorico(ex: Ejecutor, lecturas: LecturaMep[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < lecturas.length; i += 500) {
    const lote = lecturas.slice(i, i + 500);
    const r = await ejecutar(
      ex,
      `INSERT IGNORE INTO tipos_cambio (tipo, tasa, vigente_desde, fuente, automatico) VALUES ${lote.map(() => "('mep', ?, ?, ?, 1)").join(', ')}`,
      lote.flatMap((l) => [l.tasa, l.fecha, l.fuente]),
    );
    n += r.affectedRows;
  }
  return n;
}

export async function manualDelDia(ex: Ejecutor, fecha: string): Promise<{ tasa: number } | null> {
  const r = await fila<{ tasa: string }>(ex, "SELECT tasa FROM tipos_cambio WHERE tipo = 'mep' AND automatico = 0 AND vigente_desde = ? FOR UPDATE", [fecha]);
  return r && { tasa: Number(r.tasa) };
}

export async function guardarManual(ex: Ejecutor, d: { fecha: string; tasa: number; usuarioId: number }): Promise<void> {
  await ejecutar(
    ex,
    `INSERT INTO tipos_cambio (tipo, tasa, vigente_desde, fuente, automatico, cargado_por) VALUES ('mep', ?, ?, 'manual', 0, ?)
     ON DUPLICATE KEY UPDATE tasa = VALUES(tasa), cargado_por = VALUES(cargado_por)`,
    [d.tasa, d.fecha, d.usuarioId],
  );
}

export async function quitarManual(ex: Ejecutor, fecha: string): Promise<boolean> {
  const r = await ejecutar(ex, "DELETE FROM tipos_cambio WHERE tipo = 'mep' AND automatico = 0 AND vigente_desde = ?", [fecha]);
  return r.affectedRows > 0;
}
