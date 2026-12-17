// Matching explicable: qué tan bien una propiedad publicada cubre lo que busca un interesado.
// Puro, sin servidor: lo usan el worker, la ficha y las pruebas.
//
// Reglas:
// - Excluyentes: la operación (publicada), el tipo (si eligió tipos), la zona (si eligió zonas: fuera
//   de ellas y de las vecinas, no entra; vecina es la que cuelga de lo mismo, como dos localidades del
//   mismo partido, o la que tiene el centro a 4 km o menos, como dos barrios de CABA) y el precio más de un 10 % arriba del máximo.
// - El resto suma puntos según su peso: cumple suma todo, parcial la mitad, no cumple nada. El
//   puntaje es lo sumado sobre lo que se evaluó (0 a 100). Entra como coincidencia desde 60.
// - Si la propiedad no tiene el dato (ambientes vacíos, precio a consultar…) cuenta como parcial:
//   no se descarta por un dato que falta.
// - Precios y expensas en otra moneda se pasan con el dólar MEP del día; sin cotización, parcial.

import { NOMBRE_OPERACION, type Moneda, type Operacion, type Periodo } from './propiedades';

export const UMBRAL_COINCIDENCIA = 60;
/** Margen sobre el precio máximo que todavía se ofrece (como parcial). */
export const TOLERANCIA_PRECIO = 0.1;
const TOLERANCIA_EXPENSAS = 0.15;
const TOLERANCIA_SUPERFICIE = 0.1;
/** Dos zonas a esta distancia (entre sus centros) o menos se consideran vecinas. */
export const RADIO_VECINA_KM = 4;

export interface Zona {
  id: number;
  padreId: number | null;
  nombre: string;
  /** Centro de la zona, si se conoce. */
  lat?: number | null;
  lon?: number | null;
}

/** Distancia en km entre dos puntos (haversine). */
export function distanciaKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function vecinas(a: Zona, b: Zona): boolean {
  if (a.padreId !== null && a.padreId === b.padreId) return true;
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return false;
  return distanciaKm({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }) <= RADIO_VECINA_KM;
}

export const CRITERIOS = ['operacion', 'tipo', 'zona', 'precio', 'ambientes', 'dormitorios', 'banos', 'cocheras', 'superficie', 'expensas', 'amenities'] as const;
export type ClaveCriterio = (typeof CRITERIOS)[number];
export type ResultadoCriterio = 'cumple' | 'parcial' | 'no';

export const NOMBRE_CRITERIO: Record<ClaveCriterio, string> = {
  operacion: 'Operación',
  tipo: 'Tipo',
  zona: 'Zona',
  precio: 'Precio',
  ambientes: 'Ambientes',
  dormitorios: 'Dormitorios',
  banos: 'Baños',
  cocheras: 'Cocheras',
  superficie: 'Superficie',
  expensas: 'Expensas',
  amenities: 'Lo que pidió',
};

const PESOS: Record<Exclude<ClaveCriterio, 'operacion' | 'tipo'>, number> = {
  zona: 25,
  precio: 30,
  ambientes: 15,
  dormitorios: 10,
  banos: 5,
  cocheras: 5,
  superficie: 5,
  expensas: 5,
  amenities: 10,
};

export interface Criterio {
  clave: ClaveCriterio;
  resultado: ResultadoCriterio;
  /** Explicación corta para la ficha: "USD 140.000, dentro de lo buscado". */
  texto: string;
}

export interface Evaluacion {
  /** Si no entra, por qué (para pruebas y depuración); null si se evaluó. */
  excluida: string | null;
  puntaje: number;
  detalle: Criterio[];
}

export interface PropiedadMatch {
  tipoId: number;
  tipo: string;
  /** La ubicación de la propiedad y todas las de arriba (barrio, localidad, partido, provincia). */
  ubicaciones: Zona[];
  operaciones: { operacion: Operacion; precio: number | null; moneda: Moneda; periodo: Periodo }[];
  ambientes: number | null;
  dormitorios: number | null;
  banos: number | null;
  cocheras: number | null;
  supTotal: number | null;
  supCubierta: number | null;
  expensas: number | null;
  monedaExpensas: Moneda | null;
  amenities: string[];
}

export interface BusquedaMatch {
  operacion: Operacion;
  moneda: Moneda;
  precioMinimo: number | null;
  precioMaximo: number | null;
  tipos: number[];
  /** Zonas elegidas, con su padre para reconocer las vecinas. */
  zonas: Zona[];
  ambientesMin: number | null;
  dormitoriosMin: number | null;
  banosMin: number | null;
  cocherasMin: number | null;
  supMin: number | null;
  expensasMax: number | null;
  /** Claves de amenities obligatorias, con su nombre para explicar. */
  amenities: { clave: string; nombre: string }[];
}

const miles = (v: number) => Math.round(v).toLocaleString('es-AR');
const plata = (v: number, m: Moneda) => `${m === 'USD' ? 'USD' : '$'} ${miles(v)}`;
const valor: Record<ResultadoCriterio, number> = { cumple: 1, parcial: 0.5, no: 0 };

/** Pasa un importe a la moneda pedida con el dólar MEP (pesos por dólar). Null si no se puede. */
export function convertir(importe: number, de: Moneda, a: Moneda, mep: number | null): number | null {
  if (de === a) return importe;
  if (!mep || mep <= 0) return null;
  return de === 'USD' ? importe * mep : importe / mep;
}

function minimo(clave: ClaveCriterio, tiene: number | null, pide: number, unidad: [string, string]): Criterio {
  const nombre = (n: number) => `${n} ${n === 1 ? unidad[0] : unidad[1]}`;
  if (tiene === null) return { clave, resultado: 'parcial', texto: `Sin dato (pide ${pide} o más)` };
  if (tiene >= pide) return { clave, resultado: 'cumple', texto: nombre(tiene) };
  if (tiene === pide - 1) return { clave, resultado: 'parcial', texto: `${nombre(tiene)}, pide ${pide}` };
  return { clave, resultado: 'no', texto: `${nombre(tiene)}, pide ${pide}` };
}

export function evaluar(p: PropiedadMatch, b: BusquedaMatch, mep: number | null): Evaluacion {
  const fuera = (motivo: string): Evaluacion => ({ excluida: motivo, puntaje: 0, detalle: [] });
  const detalle: Criterio[] = [];

  // Operación y tipo: excluyentes.
  const op = p.operaciones.find((o) => o.operacion === b.operacion);
  if (!op) return fuera('operacion');
  detalle.push({ clave: 'operacion', resultado: 'cumple', texto: NOMBRE_OPERACION[b.operacion] });
  if (b.tipos.length) {
    if (!b.tipos.includes(p.tipoId)) return fuera('tipo');
    detalle.push({ clave: 'tipo', resultado: 'cumple', texto: p.tipo });
  }

  // Zona: dentro de una elegida (o de algo que la contiene), o vecina.
  if (b.zonas.length) {
    const arriba = new Set(p.ubicaciones.map((u) => u.id));
    const propia = p.ubicaciones[0];
    const dentro = b.zonas.find((z) => arriba.has(z.id));
    if (dentro) detalle.push({ clave: 'zona', resultado: 'cumple', texto: propia && propia.id !== dentro.id ? `${propia.nombre} (${dentro.nombre})` : dentro.nombre });
    else {
      const vecina = propia && b.zonas.find((z) => vecinas(z, propia));
      if (!vecina || !propia) return fuera('zona');
      detalle.push({ clave: 'zona', resultado: 'parcial', texto: `${propia.nombre}, cerca de ${vecina.nombre}` });
    }
  }

  // Precio: dentro del rango; hasta 10 % arriba del máximo, parcial; más, no entra.
  if (b.precioMinimo !== null || b.precioMaximo !== null) {
    if (op.precio === null) detalle.push({ clave: 'precio', resultado: 'parcial', texto: 'Precio a consultar' });
    else {
      const precio = convertir(op.precio, op.moneda, b.moneda, mep);
      const original = plata(op.precio, op.moneda);
      const nota = op.moneda !== b.moneda && precio !== null ? ` (≈ ${plata(precio, b.moneda)} al MEP)` : '';
      if (precio === null) detalle.push({ clave: 'precio', resultado: 'parcial', texto: `${original}: otra moneda, sin cotización del día` });
      else if (b.precioMaximo !== null && precio > b.precioMaximo * (1 + TOLERANCIA_PRECIO)) return fuera('precio');
      else if (b.precioMaximo !== null && precio > b.precioMaximo) {
        const pct = Math.max(1, Math.round((precio / b.precioMaximo - 1) * 100));
        detalle.push({ clave: 'precio', resultado: 'parcial', texto: `${original}${nota}, ${pct} % arriba del máximo` });
      } else if (b.precioMinimo !== null && precio < b.precioMinimo) detalle.push({ clave: 'precio', resultado: 'parcial', texto: `${original}${nota}, por debajo de lo que pensaba` });
      else detalle.push({ clave: 'precio', resultado: 'cumple', texto: `${original}${nota}, dentro de lo buscado` });
    }
  }

  if (b.ambientesMin) detalle.push(minimo('ambientes', p.ambientes, b.ambientesMin, ['ambiente', 'ambientes']));
  if (b.dormitoriosMin) detalle.push(minimo('dormitorios', p.dormitorios, b.dormitoriosMin, ['dormitorio', 'dormitorios']));
  if (b.banosMin) detalle.push(minimo('banos', p.banos, b.banosMin, ['baño', 'baños']));
  if (b.cocherasMin) {
    const c = minimo('cocheras', p.cocheras, b.cocherasMin, ['cochera', 'cocheras']);
    detalle.push(p.cocheras === 0 ? { ...c, resultado: 'no', texto: 'Sin cochera' } : c);
  }

  if (b.supMin) {
    const sup = p.supCubierta ?? p.supTotal;
    const m2 = (v: number) => `${miles(v)} m²`;
    if (sup === null) detalle.push({ clave: 'superficie', resultado: 'parcial', texto: `Sin dato (pide ${m2(b.supMin)})` });
    else if (sup >= b.supMin) detalle.push({ clave: 'superficie', resultado: 'cumple', texto: m2(sup) });
    else detalle.push({ clave: 'superficie', resultado: sup >= b.supMin * (1 - TOLERANCIA_SUPERFICIE) ? 'parcial' : 'no', texto: `${m2(sup)}, pide ${m2(b.supMin)}` });
  }

  if (b.expensasMax !== null) {
    if (p.expensas === null) detalle.push({ clave: 'expensas', resultado: 'parcial', texto: 'Sin dato de expensas' });
    else {
      const exp = convertir(p.expensas, p.monedaExpensas ?? 'ARS', b.moneda, mep);
      const texto = plata(p.expensas, p.monedaExpensas ?? 'ARS');
      if (exp === null) detalle.push({ clave: 'expensas', resultado: 'parcial', texto: `${texto}: otra moneda, sin cotización del día` });
      else if (exp <= b.expensasMax) detalle.push({ clave: 'expensas', resultado: 'cumple', texto });
      else detalle.push({ clave: 'expensas', resultado: exp <= b.expensasMax * (1 + TOLERANCIA_EXPENSAS) ? 'parcial' : 'no', texto: `${texto}, más de lo que quiere pagar` });
    }
  }

  if (b.amenities.length) {
    const tiene = new Set(p.amenities);
    const faltan = b.amenities.filter((a) => !tiene.has(a.clave));
    const resultado: ResultadoCriterio = !faltan.length ? 'cumple' : faltan.length < b.amenities.length ? 'parcial' : 'no';
    detalle.push({ clave: 'amenities', resultado, texto: faltan.length ? `Le falta: ${faltan.map((a) => a.nombre.toLowerCase()).join(', ')}` : b.amenities.map((a) => a.nombre).join(', ') });
  }

  let suma = 0;
  let total = 0;
  for (const c of detalle) {
    if (c.clave === 'operacion' || c.clave === 'tipo') continue;
    const peso = PESOS[c.clave];
    total += peso;
    suma += peso * (c.clave === 'amenities' && c.resultado === 'parcial' ? parcialAmenities(b, p) : valor[c.resultado]);
  }
  const puntaje = total ? Math.round((suma / total) * 100) : 100;
  return { excluida: null, puntaje, detalle };
}

/** Amenities: parcial en proporción a cuántas tiene. */
function parcialAmenities(b: BusquedaMatch, p: PropiedadMatch): number {
  const tiene = new Set(p.amenities);
  return b.amenities.filter((a) => tiene.has(a.clave)).length / b.amenities.length;
}

export const entra = (e: Evaluacion) => e.excluida === null && e.puntaje >= UMBRAL_COINCIDENCIA;

/** "85 %": cómo se muestra el puntaje. */
export const textoPuntaje = (p: number) => `${p} %`;

export type EstadoCoincidencia = 'nueva' | 'notificada' | 'descartada' | 'enviada';

/** Lo que muestra la ficha del interesado por cada propiedad que coincide. */
export interface CoincidenciaPropiedad {
  propiedadId: number;
  codigo: string;
  titulo: string;
  ubicacion: string;
  precio: string;
  puntaje: number;
  detalle: Criterio[];
  estado: EstadoCoincidencia;
  /** Ya se la mandaron (por "Enviar propiedades", aunque haya sido antes del matching). */
  yaEnviada: boolean;
}

/** Lo que muestra la ficha de la propiedad por cada interesado que coincide. */
export interface Interesado {
  oportunidadId: number;
  personaId: number;
  persona: string;
  responsable: string | null;
  puntaje: number;
  detalle: Criterio[];
  estado: EstadoCoincidencia;
}

