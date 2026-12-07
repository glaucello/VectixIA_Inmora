// Tablas maestras (migración 003): tipos de propiedad, amenities, motivos y ubicaciones.
// No se borran: se desactivan, porque propiedades, oportunidades y visitas las referencian.

export const GRUPOS_AMENITY = ['unidad', 'edificio', 'legal', 'servicios'] as const;
export type GrupoAmenity = (typeof GRUPOS_AMENITY)[number];
export const NOMBRE_GRUPO: Record<GrupoAmenity, string> = {
  unidad: 'De la unidad',
  edificio: 'Del edificio',
  legal: 'Legales',
  servicios: 'Servicios',
};

export const TIPOS_MOTIVO = ['perdida_oportunidad', 'baja_propiedad', 'rechazo_moderacion', 'cancelacion_visita', 'anulacion_operacion'] as const;
export type TipoMotivo = (typeof TIPOS_MOTIVO)[number];
export const NOMBRE_TIPO_MOTIVO: Record<TipoMotivo, string> = {
  perdida_oportunidad: 'Oportunidad perdida',
  baja_propiedad: 'Baja de propiedad',
  rechazo_moderacion: 'Rechazo de moderación',
  cancelacion_visita: 'Visita cancelada',
  anulacion_operacion: 'Operación anulada',
};

export const TIPOS_UBICACION = ['provincia', 'partido', 'localidad', 'barrio', 'sub_barrio'] as const;
export type TipoUbicacion = (typeof TIPOS_UBICACION)[number];
export const NOMBRE_TIPO_UBICACION: Record<TipoUbicacion, string> = {
  provincia: 'Provincia',
  partido: 'Partido / departamento',
  localidad: 'Localidad',
  barrio: 'Barrio',
  sub_barrio: 'Sub-barrio',
};

/** Qué se puede crear a mano debajo de cada tipo (provincias y partidos vienen de Georef). */
export const HIJOS_PERMITIDOS: Record<TipoUbicacion, TipoUbicacion[]> = {
  provincia: [],
  partido: ['localidad', 'barrio'],
  localidad: ['barrio'],
  barrio: ['sub_barrio'],
  sub_barrio: [],
};

export interface TipoPropiedad {
  id: number;
  clave: string;
  nombre: string;
  orden: number;
  usaAmbientes: boolean;
  activo: boolean;
}

export interface Amenity {
  id: number;
  clave: string;
  nombre: string;
  grupo: GrupoAmenity;
  esFiltro: boolean;
  orden: number;
  activo: boolean;
}

export interface Motivo {
  id: number;
  tipo: TipoMotivo;
  nombre: string;
  orden: number;
  activo: boolean;
}

export interface Maestros {
  tipos: TipoPropiedad[];
  amenities: Amenity[];
  motivos: Motivo[];
}

export interface Ubicacion {
  id: number;
  padreId: number | null;
  tipo: TipoUbicacion;
  nombre: string;
  ruta: string;
  /** Viene de Georef (los datos oficiales); las cargadas a mano no. */
  oficial: boolean;
  activa: boolean;
  hijos: number;
  lat: number | null;
  lon: number | null;
}

export const LARGOS_MAESTROS = { tipo: 60, amenity: 80, motivo: 80, ubicacion: 120 } as const;

/** "Villa Gral. Belgrano" → "villa-gral-belgrano" (igual que scripts/geografia-lib.mjs). */
export function slug(texto: string): string {
  return (
    texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 130) || 'sin-nombre'
  );
}

/** Texto completo para autocompletar de una ubicación nueva, a partir de la de su padre. */
export function rutaHija(nombre: string, padre: { tipo: TipoUbicacion; ruta: string }): string {
  // En CABA las comunas no se nombran: "Palermo, CABA", no "Palermo, Comuna 14, CABA".
  if (padre.tipo === 'partido' && padre.ruta.endsWith(', CABA')) return `${nombre}, CABA`;
  return `${nombre}, ${padre.ruta}`.slice(0, 400);
}
