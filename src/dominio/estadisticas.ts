// Estadísticas diarias de cada propiedad en el sitio: lo que pasó en un día de Argentina (UTC-3, sin
// horario de verano), consolidado desde los eventos del portal, las consultas y las visitas.

/** Días que se vuelven a calcular en cada pasada del worker (hoy y ayer: los eventos tardíos de medianoche). */
export const DIAS_RECALCULO = 2;
/** Al arrancar el worker se rehacen estos días, por si estuvo apagado. */
export const DIAS_AL_ARRANCAR = 90;
/** Los eventos crudos se borran pasado este plazo; lo consolidado queda. */
export const DIAS_EVENTOS = 400;
/** Período que se muestra en la ficha y en el panel. */
export const DIAS_PERIODO = 30;

export const METRICAS = ['vistas', 'consultas', 'clicsWhatsapp', 'favoritos', 'descargasPdf', 'visitasRealizadas'] as const;
export type Metrica = (typeof METRICAS)[number];

export const NOMBRE_METRICA: Record<Metrica, string> = {
  vistas: 'Vistas de la ficha',
  consultas: 'Consultas',
  clicsWhatsapp: 'Clics en WhatsApp',
  favoritos: 'Veces que la guardaron',
  descargasPdf: 'Descargas del PDF',
  visitasRealizadas: 'Visitas realizadas',
};

export type Totales = Record<Metrica, number> & { visitantes: number };

export interface Dia extends Totales {
  fecha: string;
}

export const ceros = (): Totales => ({ vistas: 0, visitantes: 0, consultas: 0, clicsWhatsapp: 0, favoritos: 0, descargasPdf: 0, visitasRealizadas: 0 });

/** Fecha (AAAA-MM-DD) corrida n días. Se calcula en UTC al mediodía: no hay saltos de hora. */
export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Inicio y fin (exclusivo) en UTC de un día de Argentina. */
export function rangoDia(fecha: string): { desde: Date; hasta: Date } {
  const desde = new Date(`${fecha}T00:00:00-03:00`);
  return { desde, hasta: new Date(desde.getTime() + 86_400_000) };
}

/** Los n días que terminan en `hasta` (incluido), del más viejo al más nuevo. */
export function ultimosDias(hasta: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => sumarDias(hasta, i - n + 1));
}

/** Completa con ceros los días sin movimiento, para que la serie no tenga huecos. */
export function completarSerie(filas: Dia[], dias: string[]): Dia[] {
  const por = new Map(filas.map((f) => [f.fecha, f]));
  return dias.map((fecha) => por.get(fecha) ?? { fecha, ...ceros() });
}

export function sumar(filas: Totales[]): Totales {
  const t = ceros();
  for (const f of filas) for (const k of Object.keys(t) as (keyof Totales)[]) t[k] += f[k];
  return t;
}

/**
 * Cambio contra el período anterior, en porcentaje entero. Sin base (el anterior en cero) no hay
 * porcentaje que tenga sentido: devuelve null y la pantalla dice "nuevo" o nada.
 */
export function variacion(actual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((actual - anterior) / anterior) * 100);
}

/** Consultas cada 100 vistas, con un decimal. Sin vistas no hay tasa. */
export function tasaConsulta(consultas: number, vistas: number): number | null {
  if (vistas === 0) return null;
  return Math.round((consultas / vistas) * 1000) / 10;
}
