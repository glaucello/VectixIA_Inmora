// Cuenta del buscador (Fase 3, bloque 3): favoritos, comparador, alertas por correo y búsquedas sin
// resultado. Funciones puras: describen una búsqueda en palabras y deciden cuándo toca revisar una alerta.
import { monedaDelFiltro, superficie, type FiltrosPortal, type TarjetaPortal } from './portal-busqueda';
import { NOMBRE_OPERACION } from './propiedades';

export const MAX_FAVORITOS = 200;
export const MAX_COMPARAR = 4;
export const MAX_ALERTAS = 10;
/** Propiedades que se listan en un correo de alerta; el resto se ve con el botón. */
export const MAX_POR_CORREO = 10;
/** Hora de Argentina a partir de la cual salen las alertas diarias y semanales. */
export const HORA_ALERTAS = 9;
/** Búsquedas sin resultado que se registran por visitante y por día (corta el abuso del registro). */
export const MAX_SIN_RESULTADO_DIA = 30;

export const FRECUENCIAS = ['inmediata', 'diaria', 'semanal'] as const;
export type Frecuencia = (typeof FRECUENCIAS)[number];
export const NOMBRE_FRECUENCIA: Record<Frecuencia, string> = {
  inmediata: 'Apenas se publique',
  diaria: 'Una vez por día',
  semanal: 'Una vez por semana',
};

export interface Alerta {
  id: number;
  nombre: string;
  descripcion: string;
  frecuencia: Frecuencia;
  activa: boolean;
  /** /buscar?… con los criterios guardados. */
  enlace: string;
  creadaEn: string;
  ultimoEnvio: string | null;
}

export interface Favorito {
  propiedadId: number;
  codigo: string;
  titulo: string;
  nota: string | null;
  guardadoEn: string;
  /** null si ya no está publicada (se vendió, se pausó…). */
  tarjeta: TarjetaPortal | null;
}

/** Lo que se guarda de una búsqueda: los filtros, sin página ni orden. */
export function criteriosAlerta(f: FiltrosPortal): FiltrosPortal {
  const { pagina: _p, orden: _o, ...resto } = f;
  return resto;
}

/** Criterios de una búsqueda sin resultado: tampoco la zona del mapa (cambia con cada arrastre). */
export function criteriosSinResultado(f: FiltrosPortal): FiltrosPortal {
  const { zona: _z, ...resto } = criteriosAlerta(f);
  return resto;
}

export const tieneCriterios = (f: FiltrosPortal) => Object.keys(criteriosAlerta(f)).length > 0;

const miles = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 0 });

export interface NombresFiltros {
  /** Nombre del tipo elegido ("Departamento"). */
  tipo?: string | null;
  /** Ruta de la ubicación elegida ("Palermo, CABA"). */
  lugar?: string | null;
  /** Nombre de cada amenity por clave. */
  amenities?: Record<string, string>;
}

/**
 * La búsqueda en palabras: "Departamento en venta en Palermo, CABA, hasta USD 150.000, 3 o más
 * ambientes". Va en el correo de la alerta, en Mi cuenta y en el panel (demanda sin oferta).
 */
export function describirBusqueda(f: FiltrosPortal, n: NombresFiltros = {}): string {
  const op = f.operacion ? NOMBRE_OPERACION[f.operacion].toLowerCase() : 'venta o alquiler';
  const base = `${n.tipo ?? 'Propiedades'} en ${op}${n.lugar ? ` en ${n.lugar}` : ''}`;
  const extra: string[] = [];
  const signo = monedaDelFiltro(f) === 'USD' ? 'USD' : '$';
  if (f.precioMin && f.precioMax) extra.push(`entre ${signo} ${miles(f.precioMin)} y ${signo} ${miles(f.precioMax)}`);
  else if (f.precioMax) extra.push(`hasta ${signo} ${miles(f.precioMax)}`);
  else if (f.precioMin) extra.push(`desde ${signo} ${miles(f.precioMin)}`);
  const minimo = (v: number | undefined, uno: string, varios: string) => v && extra.push(v === 1 ? `1 ${uno} o más` : `${v} ${varios} o más`);
  minimo(f.ambientes, 'ambiente', 'ambientes');
  minimo(f.dormitorios, 'dormitorio', 'dormitorios');
  minimo(f.banos, 'baño', 'baños');
  if (f.supMin && f.supMax) extra.push(`de ${miles(f.supMin)} a ${miles(f.supMax)} m²`);
  else if (f.supMin) extra.push(`desde ${miles(f.supMin)} m²`);
  else if (f.supMax) extra.push(`hasta ${miles(f.supMax)} m²`);
  if (f.expensasMax) extra.push(`expensas hasta $ ${miles(f.expensasMax)}`);
  if (f.amenities?.length) extra.push(`con ${f.amenities.map((a) => (n.amenities?.[a] ?? a.replace(/_/g, ' ')).toLowerCase()).join(', ')}`);
  if (f.destacadas) extra.push('solo destacadas');
  if (f.zona) extra.push('en una zona del mapa');
  const texto = [base, ...extra].join(', ');
  return texto.length > 250 ? `${texto.slice(0, 249)}…` : texto;
}

/** "3 propiedades nuevas" / "1 propiedad nueva". */
export const cantidadNuevas = (n: number) => (n === 1 ? '1 propiedad nueva' : `${n} propiedades nuevas`);

const MS_DIA = 86_400_000;

/**
 * Límites para elegir qué alertas revisar ahora (fechas en UTC). Argentina no tiene horario de verano:
 * el día empieza a las 03:00 UTC.
 * - inmediata: en cada pasada del worker.
 * - diaria: desde las 9 de Argentina, si no se revisó hoy.
 * - semanal: desde las 9, si la última revisión fue hace 7 días o más (por fecha, no por hora).
 */
export function limitesRevision(ahora: Date, fechaAr: string, horaAr: number): { conHorario: boolean; inicioHoy: Date; inicioSemana: Date; ultimaInmediata: Date } {
  const inicioHoy = new Date(`${fechaAr}T00:00:00-03:00`);
  return {
    conHorario: horaAr >= HORA_ALERTAS,
    inicioHoy,
    inicioSemana: new Date(inicioHoy.getTime() - 6 * MS_DIA),
    // Dos pasadas seguidas del worker no revisan dos veces la misma alerta inmediata.
    ultimaInmediata: new Date(ahora.getTime() - 50_000),
  };
}

/** Lo mismo que la consulta del worker, para una alerta (lo usan las pruebas). */
export function tocaRevisar(frecuencia: Frecuencia, revisadaEn: Date | null, l: ReturnType<typeof limitesRevision>): boolean {
  if (frecuencia === 'inmediata') return !revisadaEn || revisadaEn < l.ultimaInmediata;
  if (!l.conHorario) return false;
  return !revisadaEn || revisadaEn < (frecuencia === 'diaria' ? l.inicioHoy : l.inicioSemana);
}

/** Precio por m² de la primera operación (para el comparador), o null si no se puede calcular. */
export function precioM2(t: TarjetaPortal): { valor: number; moneda: 'USD' | 'ARS' } | null {
  const op = t.operaciones[0];
  const sup = superficie(t);
  if (!op || op.precio === null || !op.precioVisible || !sup || sup <= 0 || op.periodo !== 'total') return null;
  return { valor: Math.round(op.precio / sup), moneda: op.moneda };
}
