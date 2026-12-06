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
  /** Logos propios de la versión que se muestra (null = el de VectixIA). Se usan también para refrescar la imagen. */
  logos: LogosVersion;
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

// ---------- Logos ----------
// Se aceptan PNG y JPG (los PDF los incrustan tal cual; SVG no, porque puede llevar código).
// Se validan leyendo el contenido real, no la extensión ni el tipo que manda el navegador.

export const VARIANTES_LOGO = ['principal', 'negativo', 'isotipo'] as const;
export type VarianteLogo = (typeof VARIANTES_LOGO)[number];

export const NOMBRE_VARIANTE: Record<VarianteLogo, { titulo: string; ayuda: string }> = {
  principal: { titulo: 'Logo principal', ayuda: 'Para fondos claros: menú, login, portal y PDF.' },
  negativo: { titulo: 'Logo negativo', ayuda: 'Para fondos oscuros (cabecera oscura o de color). Si falta, se usa el principal.' },
  isotipo: { titulo: 'Isotipo', ayuda: 'El símbolo solo, casi cuadrado: menú angosto, celular e ícono de la app.' },
};

export const LOGO_MAXIMO_BYTES = 2 * 1024 * 1024;
export const LOGO_LADO_MINIMO = 64;
export const LOGO_LADO_MAXIMO = 5000;
/** Ancho / alto permitido para cada variante. */
export const PROPORCION_LOGO: Record<VarianteLogo, [number, number]> = { principal: [0.5, 8], negativo: [0.5, 8], isotipo: [0.5, 2] };

/** Archivos de logo de la versión que se muestra (null = se usa el de VectixIA). */
export type LogosVersion = Record<VarianteLogo, string | null>;

export type FormatoImagen = 'png' | 'jpg';

const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Formato, ancho y alto leídos de la cabecera del PNG o del JPG, sin decodificar la imagen. */
export function medidasImagen(b: Uint8Array): { formato: FormatoImagen; ancho: number; alto: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length > 24 && FIRMA_PNG.every((x, i) => b[i] === x) && ascii(12, 4) === 'IHDR') {
    return { formato: 'png', ancho: v.getUint32(16), alto: v.getUint32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marca = b[i + 1]!;
      if (marca === 0xd8 || marca === 0x01 || (marca >= 0xd0 && marca <= 0xd7)) {
        i += 2;
        continue;
      }
      const largo = v.getUint16(i + 2);
      // SOF0..SOF15 salvo DHT (C4), JPG (C8) y DAC (CC): ahí están alto y ancho.
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { formato: 'jpg', alto: v.getUint16(i + 5), ancho: v.getUint16(i + 7) };
      }
      i += 2 + largo;
    }
  }
  return null;
}

/** null = el logo sirve; si no, el motivo para mostrar. */
export function problemaDeLogo(b: Uint8Array, variante: VarianteLogo): string | null {
  if (!b.length) return 'El archivo está vacío.';
  if (b.length > LOGO_MAXIMO_BYTES) return 'El logo supera los 2 MB. Exportalo más liviano.';
  const m = medidasImagen(b);
  if (!m) return 'El logo tiene que ser una imagen PNG o JPG.';
  if (Math.min(m.ancho, m.alto) < LOGO_LADO_MINIMO) return `El logo es muy chico (${m.ancho} × ${m.alto} px): cada lado tiene que tener al menos ${LOGO_LADO_MINIMO} px.`;
  if (Math.max(m.ancho, m.alto) > LOGO_LADO_MAXIMO) return `El logo es muy grande (${m.ancho} × ${m.alto} px): el máximo es ${LOGO_LADO_MAXIMO} px por lado.`;
  const p = m.ancho / m.alto;
  const [min, max] = PROPORCION_LOGO[variante];
  if (p < min) return 'La imagen es demasiado vertical: el ancho tiene que ser al menos la mitad del alto.';
  if (p > max) {
    return variante === 'isotipo'
      ? 'El isotipo tiene que ser casi cuadrado (el ancho, hasta el doble del alto). Para el logo con nombre usá "Logo principal".'
      : 'El logo es demasiado horizontal: el ancho puede ser hasta 8 veces el alto.';
  }
  // Archivo cortado: el PNG termina en IEND y el JPG en FFD9 (y tiene datos de imagen).
  if (m.formato === 'png' && String.fromCharCode(...b.subarray(b.length - 8, b.length - 4)) !== 'IEND') return 'El PNG está incompleto o dañado. Exportalo de nuevo.';
  if (m.formato === 'jpg' && (!b.some((x, i) => x === 0xff && b[i + 1] === 0xda) || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9)) {
    return 'El JPG está incompleto o dañado. Exportalo de nuevo.';
  }
  return null;
}
