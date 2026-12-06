// VectixIA Inmora · Tokens de diseño a partir de la marca publicada (O-14).
// Reglas puras, sin base ni archivos: en la Fase 1 este archivo pasa a src/dominio/tokens-marca.ts.
// Contraste: WCAG 2 (mismo cálculo que src/dominio/marca.ts del CRM v3).

export const RADIOS = ['recto', 'suave', 'redondeado'] as const;
export const CABECERAS = ['clara', 'oscura', 'color'] as const;

export interface MarcaEntrada {
  colorPrimario: string;
  colorSecundario: string;
  colorFondo: string;
  colorTexto: string;
  fuenteTitulos: string; // clave de fuentes_disponibles
  fuenteTexto: string;
  radioBordes: (typeof RADIOS)[number];
  estiloCabecera: (typeof CABECERAS)[number];
}

/** Manual de Marca de VectixIA: tema de la demo, inicial de cada cliente y respaldo. */
export const MARCA_VECTIXIA: MarcaEntrada = {
  colorPrimario: '#142B4A',
  colorSecundario: '#16B8D4',
  colorFondo: '#F1F5F9',
  colorTexto: '#334155',
  fuenteTitulos: 'sora',
  fuenteTexto: 'inter',
  radioBordes: 'suave',
  estiloCabecera: 'clara',
};

const BLANCO = '#FFFFFF';
const NEGRO = '#000000';

// ---------- Color ----------

export const esColor = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}
function hex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function luminancia(c: string): number {
  const canal = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(c);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Relación de contraste WCAG 2 (1 a 21). */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Mezcla `a` con `b`; peso = proporción de `b` (0 a 1). */
export function mezclar(a: string, b: string, peso: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return hex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * peso) as [number, number, number]);
}

/** Oscurece `color` de a pasos hasta lograr `minimo` de contraste sobre `fondo` (conserva el tono). */
export function oscurecerHasta(color: string, fondo: string, minimo: number): string {
  let c = color;
  for (let p = 0; contraste(c, fondo) < minimo && p <= 1; p += 0.02) c = mezclar(color, NEGRO, p);
  return c;
}

/** El que más contraste da sobre `fondo` entre los candidatos. */
function mejorSobre(fondo: string, candidatos: string[]): string {
  return candidatos.reduce((m, c) => (contraste(c, fondo) > contraste(m, fondo) ? c : m));
}

const rgba = (c: string, a: number) => {
  const [r, g, b] = rgb(c);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

// ---------- Validación (al guardar el borrador y al publicar) ----------

export const MINIMO_TEXTO = 4.5; // AA texto normal
export const MINIMO_GRAFICO = 3; // AA elementos gráficos y foco

export interface Revision {
  errores: string[]; // bloquean publicar
  avisos: string[]; // se muestran, no bloquean
}

const coma = (n: number) => n.toFixed(1).replace('.', ',');

export function revisarMarca(m: MarcaEntrada): Revision {
  const errores: string[] = [];
  const avisos: string[] = [];
  for (const [campo, v] of Object.entries({ primario: m.colorPrimario, secundario: m.colorSecundario, fondo: m.colorFondo, texto: m.colorTexto })) {
    if (!esColor(v)) errores.push(`Color ${campo}: usá el formato #RRGGBB.`);
  }
  if (errores.length) return { errores, avisos };

  // El fondo de página debe ser claro: la v1 no tiene tema oscuro.
  if (contraste(m.colorFondo, NEGRO) < 15) errores.push('El color de fondo tiene que ser claro (casi blanco).');
  const p = contraste(m.colorPrimario, BLANCO);
  if (p < MINIMO_TEXTO) errores.push(`Color primario: contraste ${coma(p)}:1 sobre blanco. Se usa en textos y botones; elegí uno más oscuro (mínimo 4,5:1).`);
  const pf = contraste(m.colorPrimario, m.colorFondo);
  if (pf < MINIMO_TEXTO) errores.push(`Color primario: contraste ${coma(pf)}:1 sobre el fondo. Mínimo 4,5:1.`);
  for (const [nombre, sup] of [['el fondo', m.colorFondo], ['blanco', BLANCO]] as const) {
    const t = contraste(m.colorTexto, sup);
    if (t < MINIMO_TEXTO) errores.push(`Color de texto: contraste ${coma(t)}:1 sobre ${nombre}. Mínimo 4,5:1.`);
  }
  const s = contraste(m.colorSecundario, BLANCO);
  if (s < MINIMO_GRAFICO) avisos.push(`Color secundario: contraste ${coma(s)}:1 sobre blanco. Se usa en franjas y detalles; para textos y foco el sistema usa una versión más oscura automáticamente.`);
  if (contraste(m.colorPrimario, m.colorSecundario) < 1.5) avisos.push('Primario y secundario se parecen mucho: los detalles de acento casi no se van a distinguir.');
  return { errores, avisos };
}

// ---------- Tokens ----------

const ESCALA_RADIOS = {
  recto: { sm: '2px', md: '2px', lg: '4px' },
  suave: { sm: '4px', md: '8px', lg: '12px' }, // los del CRM
  redondeado: { sm: '8px', md: '16px', lg: '24px' },
} as const;

/** Colores de estado: fijos, no dependen de la marca (se distinguen además por forma e ícono). */
export const ESTADOS = {
  exito: '#15803D', // CRM
  error: '#B91C1C', // CRM
  aviso: '#B45309',
  info: '#1D4ED8',
} as const;

const FIJOS: Record<string, string> = {
  // Tipografía (px). Base 14 en backoffice; el portal usa base 16.
  '--fs-xs': '11px', '--fs-sm': '12px', '--fs-md': '13px', '--fs-base': '14px', '--fs-lg': '16px',
  '--fs-xl': '18px', '--fs-2xl': '20px', '--fs-3xl': '24px', '--fs-4xl': '32px', '--fs-5xl': '40px',
  '--lh-texto': '1.5', '--lh-titulo': '1.25',
  '--peso-normal': '400', '--peso-semi': '600', '--peso-negrita': '700',
  // Espaciado (grilla de 4 px)
  '--esp-1': '4px', '--esp-2': '8px', '--esp-3': '12px', '--esp-4': '16px', '--esp-5': '20px',
  '--esp-6': '24px', '--esp-8': '32px', '--esp-10': '40px', '--esp-12': '48px', '--esp-16': '64px',
  '--tactil-min': '44px',
  '--radio-pildora': '999px',
  '--z-cabecera': '10', '--z-menu': '20', '--z-modal': '30', '--z-aviso': '40',
  '--dur-rapida': '120ms', '--dur-media': '200ms', '--curva': 'cubic-bezier(.2, 0, 0, 1)',
};

export type Tokens = Record<`--${string}`, string>;

export function generarTokens(entrada: MarcaEntrada): Tokens {
  // Si la marca no pasa la revisión, se usa la de VectixIA: nunca se publica algo ilegible.
  const m = revisarMarca(entrada).errores.length ? MARCA_VECTIXIA : entrada;
  const { colorPrimario: pri, colorSecundario: sec, colorFondo: fon, colorTexto: tex } = m;

  const sobrePrimario = mejorSobre(pri, [BLANCO, tex]);
  const sobreSecundario = mejorSobre(sec, [BLANCO, pri, tex]);
  const secundarioTexto = oscurecerHasta(sec, BLANCO, MINIMO_TEXTO);
  const foco = oscurecerHasta(sec, fon, MINIMO_GRAFICO);
  const bordeCampo = oscurecerHasta(mezclar(pri, BLANCO, 0.5), BLANCO, MINIMO_GRAFICO);

  const cabecera = {
    clara: { fondo: BLANCO, texto: pri, logo: 'normal' },
    oscura: { fondo: pri, texto: sobrePrimario, logo: 'negativo' },
    color: { fondo: sec, texto: sobreSecundario, logo: contraste(sobreSecundario, BLANCO) > 4.5 ? 'normal' : 'negativo' },
  }[m.estiloCabecera];

  const r = ESCALA_RADIOS[m.radioBordes];
  return {
    // Base (lo que configura la inmobiliaria)
    '--marca-primario': pri,
    '--marca-secundario': sec,
    '--marca-fondo': fon,
    '--marca-texto': tex,
    '--marca-fuente-titulos': `var(--fuente-${m.fuenteTitulos}), Arial, sans-serif`,
    '--marca-fuente-texto': `var(--fuente-${m.fuenteTexto}), Arial, sans-serif`,
    // Derivados
    '--marca-superficie': BLANCO,
    '--marca-primario-hover': mezclar(pri, NEGRO, 0.15),
    '--marca-primario-suave': mezclar(pri, BLANCO, 0.9),
    '--marca-sobre-primario': sobrePrimario,
    '--marca-secundario-hover': mezclar(sec, NEGRO, 0.12),
    '--marca-secundario-suave': mezclar(sec, BLANCO, 0.88),
    '--marca-sobre-secundario': sobreSecundario,
    '--marca-secundario-texto': secundarioTexto,
    '--marca-titulo': pri,
    '--marca-enlace': pri,
    '--marca-texto-suave': mezclar(tex, BLANCO, 0.25),
    '--marca-borde': mezclar(pri, BLANCO, 0.82),
    '--marca-borde-suave': mezclar(pri, BLANCO, 0.88),
    '--marca-borde-campo': bordeCampo,
    '--marca-columna': mezclar(pri, fon, 0.9),
    '--marca-foco': foco,
    '--marca-sombra-1': `0 8px 24px ${rgba(pri, 0.12)}`,
    '--marca-sombra-2': `0 8px 24px ${rgba(pri, 0.18)}`,
    '--marca-sombra-3': `0 16px 48px ${rgba(pri, 0.2)}`,
    '--marca-cabecera-fondo': cabecera.fondo,
    '--marca-cabecera-texto': cabecera.texto,
    '--marca-cabecera-logo': cabecera.logo,
    // Mapa
    '--mapa-pin': pri,
    '--mapa-pin-activo': secundarioTexto,
    '--mapa-cluster': pri,
    '--mapa-cluster-texto': sobrePrimario,
    '--mapa-cluster-anillo': sec,
    // Radios según el estilo elegido
    '--radio-sm': r.sm,
    '--radio-md': r.md,
    '--radio-lg': r.lg,
    // Estados (fijos)
    ...Object.fromEntries(Object.entries(ESTADOS).flatMap(([k, v]) => [[`--estado-${k}`, v], [`--estado-${k}-suave`, mezclar(v, BLANCO, 0.94)]])),
    ...FIJOS,
  } as Tokens;
}

/** Bloque CSS que el layout raíz inyecta en el servidor (sin parpadeo al cargar). */
export function cssDeTokens(t: Tokens): string {
  return ':root{' + Object.entries(t).map(([k, v]) => `${k}:${v}`).join(';') + '}';
}

/** Valores para los lugares que no leen CSS: manifiesto de la PWA, correos y PDF. */
export function tokensExternos(t: Tokens) {
  return {
    pwa: { theme_color: t['--marca-cabecera-fondo'], background_color: t['--marca-fondo'] },
    correo: { primario: t['--marca-primario'], secundario: t['--marca-secundario'], texto: t['--marca-texto'], fondo: t['--marca-fondo'], botonTexto: t['--marca-sobre-primario'] },
    pdf: { primario: t['--marca-primario'], franja: t['--marca-secundario'], texto: t['--marca-texto'] },
  };
}
