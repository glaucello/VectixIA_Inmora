// Tema del sitio a partir de la marca aplicada (Configuración → Identidad de marca).
// Reglas puras: arma el CSS que el layout raíz inyecta en el servidor. Sin base ni archivos.
import { CABECERAS, MARCA_VECTIXIA, RADIOS, cssDeTokens, esColor, generarTokens, type MarcaEntrada } from './tokens-marca';

export interface FuenteTema {
  clave: string;
  nombre: string;
  regular: string;
  semi: string;
  negrita: string;
}

export interface Tema {
  nombreComercial: string;
  eslogan: string | null;
  marca: MarcaEntrada;
  /** Fuentes que usa la marca (títulos y texto), con sus archivos en public/fonts. */
  fuentes: FuenteTema[];
  /** Hay un logo propio subido: se usa en lugar del de VectixIA. */
  logoPropio: boolean;
  /** Cambia con cada publicación: refresca las imágenes. */
  version: string;
}

export const FUENTES_VECTIXIA: FuenteTema[] = [
  { clave: 'sora', nombre: 'Sora', regular: 'Sora-Regular.ttf', semi: 'Sora-SemiBold.ttf', negrita: 'Sora-Bold.ttf' },
  { clave: 'inter', nombre: 'Inter', regular: 'Inter_18pt-Regular.ttf', semi: 'Inter_18pt-SemiBold.ttf', negrita: 'Inter_18pt-Bold.ttf' },
];

/** Manual de Marca de VectixIA: lo que se ve si la base no responde o no hay marca aplicada. */
export const TEMA_INICIAL: Tema = {
  nombreComercial: 'VectixIA Inmora',
  eslogan: 'Tu inmobiliaria, conectada y en control.',
  marca: MARCA_VECTIXIA,
  fuentes: FUENTES_VECTIXIA,
  logoPropio: false,
  version: '0',
};

/** Datos de una versión de marca tal como vienen de la base, validados: lo que no sirve vuelve al valor de VectixIA. */
export function marcaDesdeFila(f: {
  color_primario: string;
  color_secundario: string;
  color_fondo: string;
  color_texto: string;
  fuente_titulos: string;
  fuente_texto: string;
  radio_bordes: string;
  estilo_cabecera: string;
}): MarcaEntrada {
  const color = (v: string, porDefecto: string) => (esColor(v) ? v.toUpperCase() : porDefecto);
  const m = MARCA_VECTIXIA;
  return {
    colorPrimario: color(f.color_primario, m.colorPrimario),
    colorSecundario: color(f.color_secundario, m.colorSecundario),
    colorFondo: color(f.color_fondo, m.colorFondo),
    colorTexto: color(f.color_texto, m.colorTexto),
    fuenteTitulos: f.fuente_titulos || m.fuenteTitulos,
    fuenteTexto: f.fuente_texto || m.fuenteTexto,
    radioBordes: (RADIOS as readonly string[]).includes(f.radio_bordes) ? (f.radio_bordes as MarcaEntrada['radioBordes']) : m.radioBordes,
    estiloCabecera: (CABECERAS as readonly string[]).includes(f.estilo_cabecera)
      ? (f.estilo_cabecera as MarcaEntrada['estiloCabecera'])
      : m.estiloCabecera,
  };
}

const seguro = (v: string) => /^[\w.-]+$/.test(v);

/** @font-face de cada fuente (autoalojadas en public/fonts) y su variable --fuente-<clave>, que usan los tokens. */
export function cssFuentes(fuentes: FuenteTema[]): string {
  return fuentes
    .filter((f) => seguro(f.clave) && seguro(f.regular) && seguro(f.semi) && seguro(f.negrita))
    .map((f) => {
      const familia = `Marca ${f.nombre.replace(/[^\w ]/g, '')}`;
      const cara = (archivo: string, peso: string) =>
        `@font-face{font-family:'${familia}';src:url('/fonts/${archivo}') format('truetype');font-weight:${peso};font-style:normal;font-display:swap}`;
      return cara(f.regular, '400') + cara(f.semi, '500 600') + cara(f.negrita, '700') + `:root{--fuente-${f.clave}:'${familia}'}`;
    })
    .join('');
}

/** CSS completo del tema: fuentes + tokens de la marca (si la marca no pasa la revisión, salen los de VectixIA). */
export function cssDelTema(t: Tema): string {
  return cssFuentes(t.fuentes) + cssDeTokens(generarTokens(t.marca));
}
