// Dólar MEP ("bolsa" en las APIs): lectura de las fuentes y reglas de cuándo actualizar.
// Puro, sin servidor: lo usan el worker, las pruebas y la pantalla.

export interface Cotizacion {
  id: number;
  tipo: 'mep' | 'oficial_bna' | 'arca' | 'manual';
  tasa: number;
  /** Día desde el que rige (AAAA-MM-DD). */
  fecha: string;
  fuente: string;
  automatico: boolean;
  cargadoPor: string | null;
  creadoEn: string;
}

/** Una cotización leída de una fuente externa. */
export interface LecturaMep {
  tasa: number;
  fecha: string;
  fuente: string;
}

export const ZONA_ARGENTINA = 'America/Argentina/Buenos_Aires';
/** Hora (Argentina) a partir de la cual se busca el cierre del día hábil. */
export const HORA_CIERRE = { hora: 18, minuto: 30 };

const formato = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_ARGENTINA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });

/** Fecha, hora y día de la semana en Argentina. */
export function enArgentina(d: Date): { fecha: string; hora: number; minuto: number; habil: boolean } {
  const p = Object.fromEntries(formato.formatToParts(d).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute), habil: !['Sat', 'Sun'].includes(p.weekday!) };
}

/** Día hábil (lunes a viernes) y ya pasadas las 18:30 en Argentina. Los feriados se resuelven solos: la fuente repite el último cierre. */
export function tocaActualizar(ahora: Date): boolean {
  const a = enArgentina(ahora);
  return a.habil && a.hora * 60 + a.minuto >= HORA_CIERRE.hora * 60 + HORA_CIERRE.minuto;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function tasaValida(v: unknown, fuente: string): number {
  const n = typeof v === 'string' ? Number(v) : v;
  // Margen amplio: entre 1 y 10 millones de pesos por dólar.
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 1 || n > 1e7) throw new Error(`${fuente}: cotización inválida (${JSON.stringify(v)})`);
  return Math.round(n * 1e6) / 1e6;
}

const objeto = (j: unknown, fuente: string): Record<string, unknown> => {
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error(`${fuente}: respuesta inesperada`);
  return j as Record<string, unknown>;
};

/** DolarAPI (/v1/dolares/bolsa): { compra, venta, fechaActualizacion }. Se usa la venta. */
export function leerDolarApi(j: unknown): LecturaMep {
  const o = objeto(j, 'DolarAPI');
  const f = new Date(String(o.fechaActualizacion));
  if (Number.isNaN(f.getTime())) throw new Error('DolarAPI: fecha inválida');
  return { tasa: tasaValida(o.venta, 'DolarAPI'), fecha: enArgentina(f).fecha, fuente: 'dolarapi' };
}

/** ArgentinaDatos (/v1/cotizaciones/dolares/bolsa): histórico completo [{ compra, venta, fecha }]. */
export function leerArgentinaDatos(j: unknown): LecturaMep[] {
  if (!Array.isArray(j) || j.length === 0) throw new Error('ArgentinaDatos: respuesta inesperada');
  const r: LecturaMep[] = [];
  for (const x of j) {
    const o = objeto(x, 'ArgentinaDatos');
    if (typeof o.fecha !== 'string' || !FECHA.test(o.fecha)) throw new Error('ArgentinaDatos: fecha inválida');
    r.push({ tasa: tasaValida(o.venta, 'ArgentinaDatos'), fecha: o.fecha, fuente: 'argentinadatos' });
  }
  return r.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** CriptoYa (/api/dolar): mep.al30["24hs"] = { price, timestamp (segundos) }. */
export function leerCriptoYa(j: unknown): LecturaMep {
  const mep = objeto(objeto(j, 'CriptoYa').mep, 'CriptoYa');
  const al30 = objeto(mep.al30, 'CriptoYa');
  const p = objeto(al30['24hs'] ?? al30.ci, 'CriptoYa');
  const ts = Number(p.timestamp);
  if (!Number.isFinite(ts) || ts <= 0) throw new Error('CriptoYa: fecha inválida');
  return { tasa: tasaValida(p.price, 'CriptoYa'), fecha: enArgentina(new Date(ts * 1000)).fecha, fuente: 'criptoya' };
}

export const NOMBRE_FUENTE: Record<string, string> = { dolarapi: 'DolarAPI', argentinadatos: 'ArgentinaDatos', criptoya: 'CriptoYa' };
