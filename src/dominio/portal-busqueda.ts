// Búsqueda pública del portal (M1): filtros, URLs y lo que ve el visitante. Sin datos privados
// (dirección exacta, propietario, captador): solo lo que la inmobiliaria publica.
import { slug } from './maestros';
import { NOMBRE_CONSERVACION } from './propiedades';
import type { EstadoPropiedad, Moneda, Operacion, OperacionPropiedad, UbicacionPublica } from './propiedades';

/** Estados que se muestran en el portal (si además la operación está publicada). */
export const ESTADOS_PORTAL = ['activa', 'reservada', 'en_negociacion'] as const satisfies readonly EstadoPropiedad[];
export type EstadoPortal = (typeof ESTADOS_PORTAL)[number];

export const ORDENES = ['recientes', 'precio_asc', 'precio_desc'] as const;
export type Orden = (typeof ORDENES)[number];
export const NOMBRE_ORDEN: Record<Orden, string> = { recientes: 'Más recientes', precio_asc: 'Menor precio', precio_desc: 'Mayor precio' };

export const POR_PAGINA_PORTAL = 24;
/** Tope de puntos del mapa: alcanza para una cartera grande; el clustering los agrupa. */
export const MAX_PUNTOS_MAPA = 3000;

/** Rectángulo visible del mapa ("Buscar en esta zona"). */
export interface Zona {
  sur: number;
  oeste: number;
  norte: number;
  este: number;
}

export interface FiltrosPortal {
  operacion?: Operacion;
  /** Slug del tipo: "departamento", "casa"… */
  tipo?: string;
  /** Ubicación elegida en el autocompletado: incluye sus barrios y localidades. */
  ubicacion?: number;
  moneda?: Moneda;
  precioMin?: number;
  precioMax?: number;
  /** Mínimos ("2 o más"). */
  ambientes?: number;
  dormitorios?: number;
  banos?: number;
  supMin?: number;
  supMax?: number;
  expensasMax?: number;
  /** Claves de amenities (todas deben estar). */
  amenities?: string[];
  destacadas?: boolean;
  zona?: Zona;
  orden?: Orden;
  pagina?: number;
}

/** Claves del query string, cortas y legibles: /buscar?op=venta&tipo=departamento&ubic=12&max=150000 */
const CLAVES = {
  operacion: 'op',
  tipo: 'tipo',
  ubicacion: 'ubic',
  moneda: 'moneda',
  precioMin: 'min',
  precioMax: 'max',
  ambientes: 'amb',
  dormitorios: 'dorm',
  banos: 'banos',
  supMin: 'supmin',
  supMax: 'supmax',
  expensasMax: 'expmax',
  amenities: 'amen',
  destacadas: 'dest',
  zona: 'zona',
  orden: 'orden',
  pagina: 'pagina',
} as const satisfies Record<keyof FiltrosPortal, string>;

export const CLAVES_URL = CLAVES;

/** Filtros → query string (sin los vacíos ni los valores por defecto). */
export function aQuery(f: FiltrosPortal): string {
  const q = new URLSearchParams();
  for (const [k, clave] of Object.entries(CLAVES) as [keyof FiltrosPortal, string][]) {
    const v = f[k];
    if (v === undefined || v === null || v === '' || v === false) continue;
    if (k === 'orden' && v === 'recientes') continue;
    if (k === 'pagina' && v === 1) continue;
    if (k === 'amenities') {
      if ((v as string[]).length) q.set(clave, (v as string[]).join(','));
    } else if (k === 'zona') {
      const z = v as Zona;
      q.set(clave, [z.sur, z.oeste, z.norte, z.este].map((n) => n.toFixed(5)).join(','));
    } else q.set(clave, v === true ? '1' : String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/**
 * Query string → filtros. Tolerante: lo que no se entiende se ignora (es una URL pública que la gente
 * comparte y edita a mano; mejor mostrar resultados que un error).
 */
export function filtrosDeQuery(q: Record<string, string | string[] | undefined> | URLSearchParams): FiltrosPortal {
  const leer = (k: string): string | undefined => {
    const v = q instanceof URLSearchParams ? q.get(k) : q[k];
    const s = Array.isArray(v) ? v[0] : v;
    return s === null || s === undefined || s.trim() === '' ? undefined : s.trim();
  };
  const entero = (k: string, max: number) => {
    const s = leer(k);
    if (!s || !/^\d{1,12}$/.test(s)) return undefined;
    const n = Number(s);
    return n >= 1 && n <= max ? n : undefined;
  };
  const f: FiltrosPortal = {};
  const op = leer(CLAVES.operacion);
  if (op === 'venta' || op === 'alquiler' || op === 'alquiler_temporario') f.operacion = op;
  const tipo = leer(CLAVES.tipo);
  if (tipo && /^[a-z0-9-]{1,60}$/.test(tipo)) f.tipo = tipo;
  f.ubicacion = entero(CLAVES.ubicacion, 1e12);
  const moneda = leer(CLAVES.moneda)?.toUpperCase();
  if (moneda === 'USD' || moneda === 'ARS') f.moneda = moneda;
  f.precioMin = entero(CLAVES.precioMin, 1e12);
  f.precioMax = entero(CLAVES.precioMax, 1e12);
  f.ambientes = entero(CLAVES.ambientes, 20);
  f.dormitorios = entero(CLAVES.dormitorios, 20);
  f.banos = entero(CLAVES.banos, 20);
  f.supMin = entero(CLAVES.supMin, 1e7);
  f.supMax = entero(CLAVES.supMax, 1e7);
  f.expensasMax = entero(CLAVES.expensasMax, 1e10);
  const amen = leer(CLAVES.amenities)
    ?.split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9_-]{1,60}$/.test(s));
  if (amen?.length) f.amenities = [...new Set(amen)].slice(0, 20);
  if (leer(CLAVES.destacadas) === '1') f.destacadas = true;
  const zona = leer(CLAVES.zona)?.split(',').map(Number);
  if (zona?.length === 4 && zona.every(Number.isFinite)) {
    const [sur, oeste, norte, este] = zona as [number, number, number, number];
    if (sur < norte && oeste < este && sur >= -90 && norte <= 90 && oeste >= -180 && este <= 180) f.zona = { sur, oeste, norte, este };
  }
  const orden = leer(CLAVES.orden);
  if (orden && (ORDENES as readonly string[]).includes(orden)) f.orden = orden as Orden;
  f.pagina = entero(CLAVES.pagina, 500);
  // Sin claves undefined: así se compara y serializa limpio.
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as FiltrosPortal;
}

/** Cuántos filtros "extra" hay activos (para el botón "Más filtros"). */
export function filtrosExtra(f: FiltrosPortal): number {
  return [f.banos, f.supMin, f.supMax, f.expensasMax, f.destacadas || undefined].filter((v) => v !== undefined).length + (f.amenities?.length ?? 0);
}

// ── Lo que ve el visitante ────────────────────────────────────────────────────

export type OperacionPublica = Pick<OperacionPropiedad, 'operacion' | 'precio' | 'moneda' | 'periodo' | 'precioVisible'>;

export interface FotoPublica {
  id: number;
  ancho: number | null;
  alto: number | null;
  alt: string | null;
}

export interface TarjetaPortal {
  id: number;
  codigo: string;
  /** Segmento de la URL de la ficha: "p-0001-departamento-3-ambientes-en-palermo". */
  slug: string;
  titulo: string;
  tipo: string;
  ubicacion: string;
  estado: EstadoPortal;
  destacada: boolean;
  operaciones: OperacionPublica[];
  ambientes: number | null;
  dormitorios: number | null;
  banos: number | null;
  cocheras: number | null;
  supCubierta: number | null;
  supTotal: number | null;
  foto: FotoPublica | null;
  fotos: number;
}

export interface FichaPortal extends TarjetaPortal {
  descripcion: string | null;
  toilettes: number | null;
  supSemicubierta: number | null;
  supTerreno: number | null;
  aEstrenar: boolean;
  antiguedad: number | null;
  disposicion: string | null;
  orientacion: string | null;
  conservacion: string | null;
  expensas: number | null;
  expensasExtra: number | null;
  monedaExpensas: Moneda | null;
  operaciones: (OperacionPublica & { condiciones: string | null })[];
  amenities: { nombre: string; grupo: string }[];
  medios: (FotoPublica & { tipo: 'foto' | 'plano' })[];
  videoUrl: string | null;
  tour360Url: string | null;
  ubicacionPublica: UbicacionPublica;
  /** Punto público (aproximado o exacto); null si la ubicación está oculta. */
  punto: { lat: number; lon: number } | null;
  /** Camino de la ubicación, de la provincia al barrio (migas de pan). */
  migas: { id: number; nombre: string }[];
  publicadaEn: string | null;
  actualizadaEn: string;
}

/** Punto del mapa (GeoJSON): lo justo para el pin y la tarjeta emergente. */
export interface PuntoMapa {
  id: number;
  slug: string;
  titulo: string;
  precio: string;
  /** Para el pin: "USD 120k", "$ 1,5M". */
  corto: string;
  foto: number | null;
}

/** Moneda en la que se filtra el precio cuando no se eligió ninguna: pesos en alquileres, dólares en el resto. */
export const monedaDelFiltro = (f: Pick<FiltrosPortal, 'moneda' | 'operacion'>): Moneda => f.moneda ?? (f.operacion && f.operacion !== 'venta' ? 'ARS' : 'USD');

/**
 * Pone adelante las operaciones que cumplen lo buscado, sin cambiar el resto del orden: quien busca
 * alquiler ve primero el alquiler de una propiedad que también está en venta.
 */
export function segunBusqueda<T extends OperacionPublica>(ops: T[], f: Pick<FiltrosPortal, 'operacion' | 'moneda' | 'precioMin' | 'precioMax'>): T[] {
  const porPrecio = f.precioMin !== undefined || f.precioMax !== undefined;
  const moneda = porPrecio ? monedaDelFiltro(f) : f.moneda;
  const cumple = (o: T) =>
    (!f.operacion || o.operacion === f.operacion) &&
    (!moneda || o.moneda === moneda) &&
    (!porPrecio || (o.precio !== null && o.precioVisible && o.precio >= (f.precioMin ?? 0) && o.precio <= (f.precioMax ?? Infinity)));
  return [...ops.filter(cumple), ...ops.filter((o) => !cumple(o))];
}

/** Precio abreviado para el pin del mapa. Los alquileres (menos de 10.000) van enteros: 1.800 no es "2k". */
export function precioCorto(o: OperacionPublica | null): string {
  if (!o || o.precio === null || !o.precioVisible) return 'Consultar';
  const p = o.precio;
  const n = p >= 999_500 ? `${(p / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 2 })}M` : p >= 1e4 ? `${Math.round(p / 1e3)}k` : p.toLocaleString('es-AR', { maximumFractionDigits: 0 });
  return `${o.moneda === 'USD' ? 'USD' : '$'} ${n}`;
}

// ── URLs de la ficha ──────────────────────────────────────────────────────────

export const slugFicha = (codigo: string, titulo: string) => `${codigo.toLowerCase()}-${slug(titulo)}`.slice(0, 120).replace(/-+$/, '');
export const urlFicha = (codigo: string, titulo: string) => `/propiedad/${slugFicha(codigo, titulo)}`;

/** "p-0042-casa-en-gonnet" → "P-0042". El resto del slug es decorativo (si cambia el título, se redirige). */
export function codigoDeSlug(s: string): string | null {
  const m = /^p-(\d{1,10})(?:-|$)/i.exec(s);
  return m ? `P-${m[1]}` : null;
}

// ── Video y 360° embebidos (solo proveedores conocidos; lo demás va como enlace) ──

/** URL de YouTube o Vimeo → URL del reproductor embebido (YouTube sin cookies). */
export function videoEmbebido(url: string | null): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0] ?? null;
  else if (host === 'youtube.com') id = u.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(u.pathname)?.[1] ?? null;
  if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const v = /(\d{6,12})/.exec(u.pathname)?.[1];
    if (v) return `https://player.vimeo.com/video/${v}`;
  }
  return null;
}

/** Recorrido 360° de Matterport o Kuula → URL embebible. */
export function recorridoEmbebido(url: string | null): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\./, '');
  if (host === 'my.matterport.com' && u.searchParams.get('m')) return `https://my.matterport.com/show/?m=${encodeURIComponent(u.searchParams.get('m')!)}`;
  if (host === 'kuula.co' && /^\/(share|embed)\//.test(u.pathname)) return `https://kuula.co${u.pathname}`;
  return null;
}

/** Hosts permitidos en frame-src (CSP), en sintonía con las dos funciones de arriba. */
export const HOSTS_EMBEBIDOS = ['https://www.youtube-nocookie.com', 'https://player.vimeo.com', 'https://my.matterport.com', 'https://kuula.co'];

// ── WhatsApp ──────────────────────────────────────────────────────────────────

/** wa.me con el mensaje prellenado y el código de la propiedad (para que el agente sepa de cuál hablan). */
export function enlaceWhatsapp(numeroE164: string, texto: string): string | null {
  const digitos = numeroE164.replace(/\D/g, '');
  if (digitos.length < 8 || digitos.length > 15) return null;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(texto)}`;
}

/** Superficie para mostrar: la cubierta si se conoce, si no la total. */
export const superficie = (t: Pick<TarjetaPortal, 'supCubierta' | 'supTotal'>) => t.supCubierta ?? t.supTotal;

export const NOMBRE_ESTADO_PORTAL: Record<EstadoPortal, string | null> = { activa: null, reservada: 'Reservada', en_negociacion: 'En negociación' };

export type { Operacion };

// ── Lo que muestran la ficha del portal y su PDF ──

const m2 = (n: number | null) => (n === null ? null : `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })} m²`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

/** Características cargadas, en el orden en que se muestran. */
export function caracteristicasFicha(f: FichaPortal): [string, string | number][] {
  const todas: [string, string | number | null][] = [
    ['Superficie total', m2(f.supTotal)],
    ['Superficie cubierta', m2(f.supCubierta)],
    ['Semicubierta', m2(f.supSemicubierta)],
    ['Terreno', m2(f.supTerreno)],
    ['Ambientes', f.ambientes],
    ['Dormitorios', f.dormitorios],
    ['Baños', f.banos],
    ['Toilettes', f.toilettes],
    ['Cocheras', f.cocheras],
    ['Antigüedad', f.aEstrenar ? 'A estrenar' : f.antiguedad !== null ? (f.antiguedad === 0 ? 'Menos de 1 año' : `${f.antiguedad} ${f.antiguedad === 1 ? 'año' : 'años'}`) : null],
    ['Disposición', f.disposicion && capital(f.disposicion)],
    ['Orientación', f.orientacion && capital(f.orientacion)],
    ['Estado', f.conservacion && (NOMBRE_CONSERVACION[f.conservacion as keyof typeof NOMBRE_CONSERVACION] ?? capital(f.conservacion))],
  ];
  return todas.filter((x): x is [string, string | number] => x[1] !== null && x[1] !== '' && x[1] !== 0);
}

/** "Expensas $ 85.000 + extraordinarias $ 10.000", o null si no hay. */
export function expensasFicha(f: Pick<FichaPortal, 'expensas' | 'expensasExtra' | 'monedaExpensas'>): string | null {
  if (!f.expensas || f.expensas <= 0) return null;
  const plata = (n: number) => `${f.monedaExpensas === 'USD' ? 'USD' : '$'} ${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
  return `Expensas ${plata(f.expensas)}${f.expensasExtra ? ` + extraordinarias ${plata(f.expensasExtra)}` : ''}`;
}
