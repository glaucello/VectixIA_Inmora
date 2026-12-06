// Identidad de marca: manuales, versiones y datos editables (Configuración → Identidad de marca).
// Reglas puras y tipos compartidos por la pantalla y el servidor. Sin base ni archivos.
//
// Modelo (migración 002): la inmobiliaria guarda varios MANUALES y APLICA uno solo. Cada manual
// tiene versiones: a lo sumo un BORRADOR (lo que se está editando) y una PUBLICADA. La versión
// publicada del manual aplicado es la que usa todo el sistema; publicar archiva la anterior.
import { CABECERAS, MARCA_VECTIXIA, RADIOS, esColor, revisarMarca, type MarcaEntrada, type Revision } from './tokens-marca';

export const POSICIONES_MARCA_AGUA = ['inferior_derecha', 'inferior_izquierda', 'centro'] as const;
export type PosicionMarcaAgua = (typeof POSICIONES_MARCA_AGUA)[number];

export const NOMBRE_RADIO: Record<(typeof RADIOS)[number], string> = { recto: 'Rectos', suave: 'Suaves', redondeado: 'Redondeados' };
export const NOMBRE_CABECERA: Record<(typeof CABECERAS)[number], string> = { clara: 'Clara', oscura: 'Oscura', color: 'De color' };
export const NOMBRE_POSICION: Record<PosicionMarcaAgua, string> = {
  inferior_derecha: 'Abajo a la derecha',
  inferior_izquierda: 'Abajo a la izquierda',
  centro: 'Al centro',
};

export const LARGOS = { nombreManual: 80, descripcion: 255, nombreComercial: 80, eslogan: 120 } as const;

/** Lo que se edita de una versión. */
export interface DatosMarca extends MarcaEntrada {
  nombreComercial: string;
  eslogan: string;
  marcaAguaActiva: boolean;
  marcaAguaPosicion: PosicionMarcaAgua;
  marcaAguaOpacidad: number;
  mostrarDesarrolladoPor: boolean;
}

export const DATOS_VECTIXIA: DatosMarca = {
  ...MARCA_VECTIXIA,
  nombreComercial: 'VectixIA Inmora',
  eslogan: 'Tu inmobiliaria, conectada y en control.',
  marcaAguaActiva: false,
  marcaAguaPosicion: 'inferior_derecha',
  marcaAguaOpacidad: 40,
  mostrarDesarrolladoPor: true,
};

export interface ManualResumen {
  id: number;
  nombre: string;
  descripcion: string | null;
  aplicado: boolean;
  archivado: boolean;
  /** Número de la versión publicada (null si todavía no se publicó ninguna). */
  versionPublicada: number | null;
  /** Hay cambios guardados sin publicar. */
  tieneBorrador: boolean;
  /** Nombre comercial y colores de la última versión (publicada o borrador), para la lista. */
  nombreComercial: string;
  colorPrimario: string;
  colorSecundario: string;
}

export interface VersionResumen {
  version: number;
  estado: 'borrador' | 'publicada' | 'archivada';
  publicadoEn: string | null;
  publicadoPor: string | null;
  actualizadoEn: string;
}

export interface FuenteOpcion {
  clave: string;
  nombre: string;
}

export interface DetalleManual {
  manual: ManualResumen;
  /** Lo que se muestra en el editor: el borrador si hay; si no, la versión publicada. */
  datos: DatosMarca;
  /** Versión que se está mostrando y su estado. */
  version: number;
  estado: 'borrador' | 'publicada';
  historial: VersionResumen[];
}

/** Color escrito a mano → #RRGGBB en mayúsculas (acepta sin # y el formato corto #abc). */
export function normalizarColor(v: string): string {
  let c = v.trim().replace(/^#?/, '#');
  if (/^#[0-9a-f]{3}$/i.test(c)) c = '#' + [...c.slice(1)].map((x) => x + x).join('');
  return c.toUpperCase();
}

/**
 * Revisión de los datos antes de guardar o publicar. Los errores de contraste bloquean PUBLICAR
 * (nunca se publica algo ilegible); guardar un borrador con errores sí se permite, para seguir después.
 */
export function revisarDatos(d: DatosMarca, fuentesValidas: readonly string[]): Revision {
  const r = revisarMarca(d);
  const errores = [...r.errores];
  if (!d.nombreComercial.trim()) errores.push('Escribí el nombre comercial.');
  if (!fuentesValidas.includes(d.fuenteTitulos)) errores.push('Elegí una fuente de títulos del catálogo.');
  if (!fuentesValidas.includes(d.fuenteTexto)) errores.push('Elegí una fuente de texto del catálogo.');
  return { errores, avisos: r.avisos };
}

/** Todos los colores en formato válido: lo mínimo para poder guardar un borrador. */
export const coloresValidos = (d: Pick<DatosMarca, 'colorPrimario' | 'colorSecundario' | 'colorFondo' | 'colorTexto'>) =>
  [d.colorPrimario, d.colorSecundario, d.colorFondo, d.colorTexto].every(esColor);
