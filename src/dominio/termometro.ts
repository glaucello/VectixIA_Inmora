// Termómetro de la cartera (Fase 3, bloque 6): cómo viene cada propiedad publicada en el sitio y cómo
// está su precio por m² frente a las parecidas de la propia cartera. Funciones puras: el servicio junta
// los números y la pantalla muestra lo que sale de acá.
import type { Moneda, Operacion, Periodo } from './propiedades';

export const ESTADOS_TERMOMETRO = ['nueva', 'con_movimiento', 'miran_no_consultan', 'sin_movimiento'] as const;
export type EstadoTermometro = (typeof ESTADOS_TERMOMETRO)[number];

/** Estados que piden hacer algo: aparecen en "Para revisar" y le avisan al responsable. */
export const ESTADOS_ALERTA: readonly EstadoTermometro[] = ['miran_no_consultan', 'sin_movimiento'];

export const NOMBRE_TERMOMETRO: Record<EstadoTermometro, string> = {
  nueva: 'Recién publicada',
  con_movimiento: 'Con movimiento',
  miran_no_consultan: 'La miran y no consultan',
  sin_movimiento: 'Sin movimiento',
};

/** Parámetros de la instalación (tabla parametros) con su valor por defecto. */
export const PARAM_TERMOMETRO = { dias: 'termometro.dias_sin_actividad', vistasPorConsulta: 'termometro.vistas_por_consulta' } as const;
export const UMBRALES_POR_DEFECTO: Umbrales = { dias: 30, vistasPorConsulta: 80 };

/** Menos comparables que esto no alcanza para hablar de "mercado". */
export const MIN_COMPARABLES = 3;
/** Diferencia con la mediana a partir de la que se dice que el precio está arriba o abajo. */
export const MARGEN_MERCADO_PCT = 15;
/** Después de un cambio de precio se espera este tiempo antes de sugerir otro. */
export const DIAS_TRAS_CAMBIO_PRECIO = 14;
/** No se repite el mismo aviso de una propiedad antes de este plazo. */
export const DIAS_ENTRE_AVISOS = 14;

export interface Umbrales {
  /** Ventana que se mira y días sin consultas ni visitas para marcarla. */
  dias: number;
  /** Vistas por consulta a partir de las que se sugiere revisar el precio. */
  vistasPorConsulta: number;
}

export interface Actividad {
  vistas: number;
  consultas: number;
  visitas: number;
  /** Días desde la primera publicación. */
  diasPublicada: number;
}

/**
 * El diagnóstico, en este orden:
 * 1. Muchas vistas y pocas consultas (o ninguna): la gente entra y no se convence, casi siempre por precio.
 * 2. Sin consultas ni visitas: si ya pasó la ventana, sin movimiento; si no, recién publicada.
 * 3. Lo demás tiene movimiento.
 */
export function diagnosticar(a: Actividad, u: Umbrales): EstadoTermometro {
  if (a.vistas >= u.vistasPorConsulta && (a.consultas === 0 || a.vistas / a.consultas >= u.vistasPorConsulta)) return 'miran_no_consultan';
  if (a.consultas === 0 && a.visitas === 0) return a.diasPublicada >= u.dias ? 'sin_movimiento' : 'nueva';
  return 'con_movimiento';
}

/** Por qué quedó en ese estado, en una oración. */
export function explicacion(e: EstadoTermometro, a: Actividad, u: Umbrales): string {
  const vistas = `${a.vistas} ${a.vistas === 1 ? 'vista' : 'vistas'}`;
  const consultas = a.consultas === 0 ? 'ninguna consulta' : `${a.consultas} ${a.consultas === 1 ? 'consulta' : 'consultas'}`;
  switch (e) {
    case 'miran_no_consultan':
      return `En los últimos ${u.dias} días tuvo ${vistas} y ${consultas}: la miran, pero no se animan a consultar.`;
    case 'sin_movimiento':
      return a.vistas === 0 ? `En los últimos ${u.dias} días nadie la miró en el sitio: ni vistas, ni consultas, ni visitas.` : `En los últimos ${u.dias} días no tuvo consultas ni visitas (${vistas}).`;
    case 'nueva':
      return `Lleva ${a.diasPublicada} ${a.diasPublicada === 1 ? 'día' : 'días'} publicada y todavía no tiene consultas.`;
    default: {
      const visitas = a.visitas ? ` y ${a.visitas} ${a.visitas === 1 ? 'visita' : 'visitas'}` : '';
      return `En los últimos ${u.dias} días tuvo ${vistas}, ${consultas}${visitas}.`;
    }
  }
}

/** Cuantil con interpolación lineal sobre una lista ordenada. */
export function cuantil(ordenados: number[], q: number): number {
  if (ordenados.length === 0) return Number.NaN;
  const pos = (ordenados.length - 1) * q;
  const i = Math.floor(pos);
  const resto = pos - i;
  const a = ordenados[i]!;
  const b = ordenados[Math.min(i + 1, ordenados.length - 1)]!;
  return a + (b - a) * resto;
}

export type Lectura = 'arriba' | 'en_linea' | 'abajo';

export interface Comparacion {
  operacion: Operacion;
  moneda: Moneda;
  periodo: Periodo;
  precio: number;
  supCubierta: number;
  precioM2: number;
  cantidad: number;
  mediana: number;
  bajo: number;
  alto: number;
  diferenciaPct: number;
  lectura: Lectura;
  /** Precio que la dejaría en la mediana, redondeado. */
  sugerido: number;
}

/** Redondeo "de vidriera": a mil en dólares, a cien mil en pesos de venta, a mil en alquileres. */
export function redondearPrecio(v: number, moneda: Moneda, periodo: Periodo): number {
  const paso = moneda === 'USD' ? (periodo === 'total' ? 1000 : 10) : periodo === 'total' ? 100_000 : 1000;
  return Math.max(paso, Math.round(v / paso) * paso);
}

/**
 * Precio por m² cubierto de la propiedad contra el de las comparables (misma operación, moneda y
 * período). Sin superficie o con menos de MIN_COMPARABLES no hay comparación.
 */
export function comparar(
  p: { operacion: Operacion; moneda: Moneda; periodo: Periodo; precio: number; supCubierta: number | null },
  comparablesM2: number[],
): Comparacion | null {
  if (!p.supCubierta || p.supCubierta <= 0 || !(p.precio > 0)) return null;
  const lista = comparablesM2.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (lista.length < MIN_COMPARABLES) return null;
  const precioM2 = p.precio / p.supCubierta;
  const mediana = cuantil(lista, 0.5);
  const diferenciaPct = Math.round(((precioM2 - mediana) / mediana) * 100);
  return {
    operacion: p.operacion,
    moneda: p.moneda,
    periodo: p.periodo,
    precio: p.precio,
    supCubierta: p.supCubierta,
    precioM2,
    cantidad: lista.length,
    mediana,
    bajo: cuantil(lista, 0.25),
    alto: cuantil(lista, 0.75),
    diferenciaPct,
    lectura: diferenciaPct > MARGEN_MERCADO_PCT ? 'arriba' : diferenciaPct < -MARGEN_MERCADO_PCT ? 'abajo' : 'en_linea',
    sugerido: redondearPrecio(mediana * p.supCubierta, p.moneda, p.periodo),
  };
}

/** "USD 1.850" o "$ 2.300.000": sin decimales, para m² y precios sugeridos. */
export function monto(v: number, moneda: Moneda): string {
  return `${moneda === 'USD' ? 'USD' : '$'} ${Math.round(v).toLocaleString('es-AR')}`;
}

/** Qué hacer, según el estado, la comparación de precio y si el precio cambió hace poco. */
export function sugerencias(e: EstadoTermometro | null, comparaciones: Comparacion[], diasDesdeCambioPrecio: number | null): string[] {
  const s: string[] = [];
  const reciente = diasDesdeCambioPrecio !== null && diasDesdeCambioPrecio < DIAS_TRAS_CAMBIO_PRECIO;
  const arriba = comparaciones.filter((c) => c.lectura === 'arriba');
  if (e === 'miran_no_consultan' || e === 'sin_movimiento') {
    if (reciente) {
      s.push(`El precio cambió hace ${diasDesdeCambioPrecio} ${diasDesdeCambioPrecio === 1 ? 'día' : 'días'}: esperá a ver cómo responde antes de tocarlo otra vez.`);
    } else if (arriba.length) {
      for (const c of arriba)
        s.push(`Está ${c.diferenciaPct} % arriba de la mediana de ${c.cantidad} parecidas. Hablá con el propietario de acercarla a ${monto(c.sugerido, c.moneda)}.`);
    } else if (comparaciones.length === 0) {
      s.push('Revisá el precio con el propietario.');
    }
    if (e === 'miran_no_consultan' && !arriba.length) s.push('Si el precio está bien, revisá la portada, las fotos y el título: la gente entra y no se convence.');
    if (e === 'sin_movimiento') {
      s.push('Mejorá la portada y el título para que aparezca más atractiva en los resultados.');
      s.push('Mirá "Interesados que coinciden" en esta ficha y mandásela a quienes buscan algo así.');
    }
  } else if (arriba.length && !reciente) {
    for (const c of arriba) s.push(`Por ahora tiene movimiento, pero está ${c.diferenciaPct} % arriba de la mediana de ${c.cantidad} parecidas.`);
  }
  return s;
}
