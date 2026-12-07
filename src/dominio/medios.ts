// Fotos y planos de una propiedad: tamaños, límites y tipos compartidos por servidor y pantallas.

export const TIPOS_MEDIO = ['foto', 'plano'] as const;
export type TipoMedio = (typeof TIPOS_MEDIO)[number];

/** Ancho máximo de cada variante (WebP). El original queda privado, sin metadatos. */
export const TAMANOS = { chica: 480, media: 1024, grande: 1920 } as const;
export type Tamano = keyof typeof TAMANOS;
export const ES_TAMANO = (s: string): s is Tamano => s in TAMANOS;

export const MAX_FOTO_BYTES = 20 * 1024 * 1024;
export const MAX_MEDIOS = 40;
export const LARGO_TEXTO_ALTERNATIVO = 200;

export interface Medio {
  id: number;
  tipo: TipoMedio;
  orden: number;
  portada: boolean;
  ancho: number | null;
  alto: number | null;
  textoAlternativo: string | null;
  conMarcaAgua: boolean;
  creadoEn: string;
}

/** Dirección de una variante en el backoffice (pide sesión) o en el portal (solo propiedades publicadas). */
export const urlMedio = (id: number, tamano: Tamano | 'original', publica = false) => `/api/v1/${publica ? 'portal/' : ''}medios/${id}/${tamano}`;

// ── Llaves ────────────────────────────────────────────────────────────────────

export const ESTADOS_LLAVE = ['en_oficina', 'retirada', 'devuelta_propietario', 'extraviada'] as const;
export type EstadoLlave = (typeof ESTADOS_LLAVE)[number];
export const NOMBRE_ESTADO_LLAVE: Record<EstadoLlave, string> = {
  en_oficina: 'En la oficina',
  retirada: 'Retirada',
  devuelta_propietario: 'Devuelta al propietario',
  extraviada: 'Extraviada',
};

export const MOVIMIENTOS_LLAVE = ['retiro', 'devolucion', 'entrega_propietario', 'extravio'] as const;
export type MovimientoLlave = (typeof MOVIMIENTOS_LLAVE)[number];
export const NOMBRE_MOVIMIENTO: Record<MovimientoLlave, string> = {
  retiro: 'Retiro',
  devolucion: 'Vuelve a la oficina',
  entrega_propietario: 'Entrega al propietario',
  extravio: 'Extravío',
};

/** Qué movimiento se puede registrar desde cada estado y a qué estado lleva. */
export const MOVIMIENTO_DESDE: Record<MovimientoLlave, { desde: EstadoLlave[]; hacia: EstadoLlave }> = {
  retiro: { desde: ['en_oficina'], hacia: 'retirada' },
  devolucion: { desde: ['retirada', 'extraviada', 'devuelta_propietario'], hacia: 'en_oficina' },
  entrega_propietario: { desde: ['en_oficina', 'retirada'], hacia: 'devuelta_propietario' },
  extravio: { desde: ['en_oficina', 'retirada'], hacia: 'extraviada' },
};
export const movimientosPosibles = (e: EstadoLlave) => MOVIMIENTOS_LLAVE.filter((m) => MOVIMIENTO_DESDE[m].desde.includes(e));

export interface MovimientoLlaveFila {
  id: number;
  tipo: MovimientoLlave;
  usuario: string | null;
  tercero: string | null;
  comentario: string | null;
  devolucionPrevista: string | null;
  registradoPor: string | null;
  fecha: string;
}

export interface Llave {
  id: number;
  propiedadId: number;
  codigo: string;
  descripcion: string | null;
  estado: EstadoLlave;
  /** Último retiro, si la llave está afuera. */
  quien: string | null;
  desde: string | null;
  devolucionPrevista: string | null;
  vencida: boolean;
  movimientos: MovimientoLlaveFila[];
}

/** Llave fuera de la oficina, para el tablero general. */
export interface LlaveAfuera {
  id: number;
  codigo: string;
  descripcion: string | null;
  estado: EstadoLlave;
  propiedadId: number;
  propiedadCodigo: string;
  propiedad: string;
  quien: string | null;
  desde: string | null;
  devolucionPrevista: string | null;
  vencida: boolean;
}
