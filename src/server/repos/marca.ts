import 'server-only';
import { fila, filas, type Ejecutor } from './tipos';

export interface MarcaAplicadaFila {
  manual_id: number;
  manual_nombre: string;
  version: number;
  nombre_comercial: string;
  eslogan: string | null;
  color_primario: string;
  color_secundario: string;
  color_fondo: string;
  color_texto: string;
  fuente_titulos: string;
  fuente_texto: string;
  radio_bordes: string;
  estilo_cabecera: string;
  logo_archivo: string | null;
  publicado_en: Date;
}

/** Versión publicada del manual aplicado (hay uno solo aplicado y una sola versión publicada por manual). */
export async function marcaAplicada(ex: Ejecutor): Promise<MarcaAplicadaFila | null> {
  return fila<MarcaAplicadaFila>(
    ex,
    `SELECT m.id AS manual_id, m.nombre AS manual_nombre, im.version, im.nombre_comercial, im.eslogan,
            im.color_primario, im.color_secundario, im.color_fondo, im.color_texto, im.fuente_titulos, im.fuente_texto,
            im.radio_bordes, im.estilo_cabecera, im.logo_archivo, im.publicado_en
       FROM manuales_marca m
       JOIN identidad_marca im ON im.manual_id = m.id AND im.estado = 'publicada'
      WHERE m.aplicado = 1`,
  );
}

export interface FuenteFila {
  clave: string;
  nombre: string;
  archivo_regular: string;
  archivo_semi: string;
  archivo_negrita: string;
}

export async function fuentes(ex: Ejecutor, claves: string[]): Promise<FuenteFila[]> {
  if (!claves.length) return [];
  return filas<FuenteFila>(
    ex,
    `SELECT clave, nombre, archivo_regular, archivo_semi, archivo_negrita
       FROM fuentes_disponibles WHERE activa = 1 AND clave IN (${claves.map(() => '?').join(', ')})`,
    claves,
  );
}
