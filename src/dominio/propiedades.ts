// Inventario: estados, operaciones y reglas puras de las propiedades (migración 005).
// Lo usan el servidor, las pantallas y las pruebas.

export const ESTADOS_PROPIEDAD = [
  'borrador',
  'pendiente_revision',
  'pendiente_tasacion',
  'activa',
  'reservada',
  'en_negociacion',
  'vendida',
  'alquilada',
  'pausada',
  'baja',
] as const;
export type EstadoPropiedad = (typeof ESTADOS_PROPIEDAD)[number];

export const NOMBRE_ESTADO: Record<EstadoPropiedad, string> = {
  borrador: 'Borrador',
  pendiente_revision: 'Pendiente de revisión',
  pendiente_tasacion: 'Pendiente de tasación',
  activa: 'Activa',
  reservada: 'Reservada',
  en_negociacion: 'En negociación',
  vendida: 'Vendida',
  alquilada: 'Alquilada',
  pausada: 'Pausada',
  baja: 'Baja',
};

/** Estados en los que la propiedad se ve en el portal (si además la operación está publicada). */
export const ESTADOS_VISIBLES: EstadoPropiedad[] = ['activa', 'reservada', 'en_negociacion'];

/** Ciclo de estados: a dónde se puede pasar desde cada uno. */
export const TRANSICIONES: Record<EstadoPropiedad, EstadoPropiedad[]> = {
  borrador: ['pendiente_revision', 'pendiente_tasacion', 'activa', 'baja'],
  pendiente_revision: ['borrador', 'activa', 'baja'],
  pendiente_tasacion: ['borrador', 'pendiente_revision', 'baja'],
  activa: ['reservada', 'en_negociacion', 'pausada', 'vendida', 'alquilada', 'baja'],
  reservada: ['activa', 'en_negociacion', 'vendida', 'alquilada', 'baja'],
  en_negociacion: ['activa', 'reservada', 'vendida', 'alquilada', 'baja'],
  pausada: ['activa', 'baja'],
  vendida: ['activa', 'baja'],
  alquilada: ['activa', 'baja'],
  baja: ['borrador'],
};

/** Publicar (pasar a Activa desde un estado no publicado) pide el permiso de publicación. */
export const pidePublicar = (desde: EstadoPropiedad, hacia: EstadoPropiedad) => hacia === 'activa' && !ESTADOS_VISIBLES.includes(desde);

export const OPERACIONES = ['venta', 'alquiler', 'alquiler_temporario'] as const;
export type Operacion = (typeof OPERACIONES)[number];
export const NOMBRE_OPERACION: Record<Operacion, string> = { venta: 'Venta', alquiler: 'Alquiler', alquiler_temporario: 'Alquiler temporario' };
/** Período del precio por defecto según la operación. */
export const PERIODO_POR_DEFECTO: Record<Operacion, Periodo> = { venta: 'total', alquiler: 'mensual', alquiler_temporario: 'diario' };

export const MONEDAS = ['USD', 'ARS'] as const;
export type Moneda = (typeof MONEDAS)[number];
export const PERIODOS = ['total', 'mensual', 'diario', 'semanal'] as const;
export type Periodo = (typeof PERIODOS)[number];
const SUFIJO_PERIODO: Record<Periodo, string> = { total: '', mensual: ' /mes', diario: ' /día', semanal: ' /semana' };

export const DISPOSICIONES = ['frente', 'contrafrente', 'interno', 'lateral'] as const;
export const ORIENTACIONES = ['norte', 'sur', 'este', 'oeste', 'noreste', 'noroeste', 'sureste', 'suroeste'] as const;
export const CONSERVACIONES = ['excelente', 'muy_bueno', 'bueno', 'regular', 'a_reciclar'] as const;
export const NOMBRE_CONSERVACION: Record<(typeof CONSERVACIONES)[number], string> = {
  excelente: 'Excelente',
  muy_bueno: 'Muy bueno',
  bueno: 'Bueno',
  regular: 'Regular',
  a_reciclar: 'A reciclar',
};
export const UBICACIONES_PUBLICAS = ['aproximada', 'exacta', 'oculta'] as const;
export type UbicacionPublica = (typeof UBICACIONES_PUBLICAS)[number];
export const NOMBRE_UBICACION_PUBLICA: Record<UbicacionPublica, string> = {
  aproximada: 'Aproximada (zona de unos 300 m)',
  exacta: 'Exacta',
  oculta: 'Oculta (solo el barrio)',
};

export const LARGOS_PROPIEDAD = { titulo: 160, descripcion: 6000, calle: 120, altura: 10, piso: 10, depto: 10, entreCalles: 160, codigoPostal: 10, condiciones: 500, url: 500, comentario: 500 } as const;

export interface OperacionPropiedad {
  operacion: Operacion;
  precio: number | null;
  moneda: Moneda;
  precioVisible: boolean;
  periodo: Periodo;
  publicada: boolean;
  condiciones: string | null;
}

/** Datos editables de una propiedad (alta y edición). */
export interface DatosPropiedad {
  tipoId: number;
  ubicacionId: number;
  titulo: string | null;
  descripcion: string | null;
  calle: string | null;
  altura: string | null;
  piso: string | null;
  depto: string | null;
  entreCalles: string | null;
  codigoPostal: string | null;
  ubicacionPublica: UbicacionPublica;
  ambientes: number | null;
  dormitorios: number | null;
  banos: number | null;
  toilettes: number | null;
  cocheras: number | null;
  supTotal: number | null;
  supCubierta: number | null;
  supSemicubierta: number | null;
  supTerreno: number | null;
  aEstrenar: boolean;
  antiguedad: number | null;
  disposicion: (typeof DISPOSICIONES)[number] | null;
  orientacion: (typeof ORIENTACIONES)[number] | null;
  conservacion: (typeof CONSERVACIONES)[number] | null;
  expensas: number | null;
  expensasExtra: number | null;
  monedaExpensas: Moneda | null;
  captadorId: number | null;
  responsableId: number | null;
  destacada: boolean;
  videoUrl: string | null;
  tour360Url: string | null;
  operaciones: OperacionPropiedad[];
  amenities: number[];
}

export interface Propiedad extends DatosPropiedad {
  id: number;
  codigo: string;
  estado: EstadoPropiedad;
  origen: 'backoffice' | 'portal_propietario' | 'importacion';
  tipo: string;
  ubicacion: string;
  sucursalId: number;
  lat: number;
  lon: number;
  coordenadasConfirmadas: boolean;
  captador: string | null;
  responsable: string | null;
  creadoEn: string;
  actualizadoEn: string;
  publicadaEn: string | null;
}

export interface FilaPropiedad {
  id: number;
  codigo: string;
  estado: EstadoPropiedad;
  tipo: string;
  titulo: string;
  ubicacion: string;
  direccion: string | null;
  operaciones: Pick<OperacionPropiedad, 'operacion' | 'precio' | 'moneda' | 'periodo' | 'precioVisible'>[];
  captador: string | null;
  actualizadoEn: string;
}

export interface CambioEstado {
  id: number;
  anterior: EstadoPropiedad | null;
  nuevo: EstadoPropiedad;
  motivo: string | null;
  comentario: string | null;
  usuario: string | null;
  fecha: string;
}

export interface CambioPrecio {
  id: number;
  operacion: Operacion;
  anterior: number | null;
  nuevo: number | null;
  monedaAnterior: Moneda | null;
  monedaNueva: Moneda;
  usuario: string | null;
  fecha: string;
}

export interface FiltrosPropiedades {
  q?: string;
  estado?: EstadoPropiedad;
  operacion?: Operacion;
  agente?: number;
  pagina?: number;
}

export const POR_PAGINA = 50;

/** Código visible ("P-0042"): sale del id, así que es único y no se repite nunca. */
export const codigoPara = (id: number) => `P-${String(id).padStart(4, '0')}`;

/** "USD 120.000", "$ 450.000 /mes" o "Consultar". */
export function precioTexto(o: Pick<OperacionPropiedad, 'precio' | 'moneda' | 'periodo' | 'precioVisible'>): string {
  if (o.precio === null || !o.precioVisible) return 'Consultar';
  const n = o.precio.toLocaleString('es-AR', { maximumFractionDigits: o.precio % 1 ? 2 : 0 });
  return `${o.moneda === 'USD' ? 'USD' : '$'} ${n}${SUFIJO_PERIODO[o.periodo]}`;
}

/** Título por defecto si no se escribió uno: "Departamento 3 ambientes en Palermo". */
export function tituloPorDefecto(p: { tipo: string; ambientes: number | null; ubicacion: string }): string {
  const lugar = p.ubicacion.split(',')[0]!.trim();
  const amb = p.ambientes ? ` ${p.ambientes} ${p.ambientes === 1 ? 'ambiente' : 'ambientes'}` : '';
  return `${p.tipo}${amb} en ${lugar}`;
}

/** Dirección privada en una línea: "Gorriti 4500, piso 3 B". */
export function direccionTexto(p: { calle: string | null; altura: string | null; piso: string | null; depto: string | null }): string | null {
  if (!p.calle) return null;
  const unidad = [p.piso && `piso ${p.piso}`, p.depto].filter(Boolean).join(' ');
  return `${p.calle}${p.altura ? ` ${p.altura}` : ''}${unidad ? `, ${unidad}` : ''}`;
}

/**
 * Punto público: con ubicación aproximada se corre entre 150 y 300 m en una dirección que sale
 * del id (siempre la misma para esa propiedad, así no "salta" al editarla ni se puede promediar).
 */
export function puntoPublico(id: number, lat: number, lon: number, modo: UbicacionPublica, centroZona: { lat: number; lon: number }): { lat: number; lon: number } {
  if (modo === 'exacta') return { lat, lon };
  if (modo === 'oculta') return centroZona;
  const h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  const angulo = ((h % 3600) / 3600) * 2 * Math.PI;
  const metros = 150 + ((h >>> 12) % 151);
  const dLat = (metros * Math.cos(angulo)) / 111_320;
  const dLon = (metros * Math.sin(angulo)) / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { lat: Math.round((lat + dLat) * 1e7) / 1e7, lon: Math.round((lon + dLon) * 1e7) / 1e7 };
}

export interface Punto {
  lat: number;
  lon: number;
}

/** "-34.5889, -58.4305", como las copia Google Maps. */
export const coordenadasTexto = (p: Punto) => `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`;

/** Mismos límites que valida la API. */
export const enArgentina = (p: Punto) => p.lat >= -56 && p.lat <= -21 && p.lon >= -74 && p.lon <= -53;

/** Lee coordenadas pegadas: "lat, lon" o un enlace largo de Google Maps. Null si no se entienden. */
export function leerCoordenadas(texto: string): Punto | null {
  const t = texto.trim().replace(/[−–]/g, '-');
  const n = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const r = /^https?:/i.test(t)
    ? // El lugar marcado (!3d…!4d…) manda sobre el centro de la pantalla (@…).
      (t.match(new RegExp(`!3d${n}!4d${n}`)) ?? t.match(new RegExp(`@${n},${n}`)) ?? t.match(new RegExp(`[?&](?:q|query|destination|ll)=${n}(?:,|%2C)(?:\\+|%20)?${n}`, 'i')))
    : t.match(new RegExp(`^\\(?${n}\\s*[,; ]\\s*${n}\\)?$`));
  if (!r) return null;
  const p = { lat: Number(r[1]), lon: Number(r[2]) };
  return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
}

/** Distancia aproximada en metros (para las pruebas y para avisar si un pin quedó lejos de su zona). */
export function distanciaMetros(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = 6_371_000;
  const f = (g: number) => (g * Math.PI) / 180;
  const dLat = f(b.lat - a.lat);
  const dLon = f(b.lon - a.lon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(f(a.lat)) * Math.cos(f(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
}
