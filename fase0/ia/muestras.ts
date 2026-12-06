// Propiedades de prueba. Datos FICTICIOS y sin datos personales:
// sin propietario, sin dirección exacta, sin teléfonos. Solo características.
// Es la única información que se envía a los proveedores de IA (regla P-15:
// Gemini gratis solo con datos no personales).

export interface Muestra {
  id: string;
  datos: Record<string, string | number | boolean | string[]>;
}

export const MUESTRAS: Muestra[] = [
  {
    id: 'depto-3amb-la-plata',
    datos: {
      operacion: 'venta', tipo: 'departamento', ambientes: 3, dormitorios: 2, banos: 1,
      superficie_cubierta_m2: 72, superficie_total_m2: 78, piso: 4, ascensor: true,
      orientacion: 'norte', antiguedad_anios: 12, cochera: true, balcon: true,
      barrio: 'Centro', localidad: 'La Plata', provincia: 'Buenos Aires',
      expensas_aprox: 'ARS 95.000', apto_credito: true,
      amenities: ['laundry', 'terraza común'],
      cercanias: ['plaza a 2 cuadras', 'colegios', 'líneas de colectivo'],
    },
  },
  {
    id: 'casa-city-bell',
    datos: {
      operacion: 'venta', tipo: 'casa', ambientes: 5, dormitorios: 3, banos: 2,
      superficie_cubierta_m2: 160, superficie_terreno_m2: 600, plantas: 2,
      antiguedad_anios: 25, cochera: 'doble, semicubierta', pileta: true, parrilla: true,
      calefaccion: 'losa radiante', estado: 'muy bueno, cocina reciclada en 2024',
      barrio: 'City Bell', localidad: 'La Plata', provincia: 'Buenos Aires',
      cercanias: ['Camino Centenario', 'centro comercial de City Bell'],
    },
  },
  {
    id: 'mono-alquiler-palermo',
    datos: {
      operacion: 'alquiler', tipo: 'departamento', ambientes: 1, banos: 1,
      superficie_cubierta_m2: 34, piso: 7, ascensor: true, balcon: false,
      amoblado: true, luminoso: true, antiguedad_anios: 5,
      barrio: 'Palermo', localidad: 'Ciudad Autónoma de Buenos Aires',
      requisitos: 'garantía propietaria o seguro de caución',
      amenities: ['gimnasio', 'SUM', 'seguridad 24 h'],
      cercanias: ['subte línea D', 'bares y restaurantes'],
    },
  },
  {
    id: 'lote-funes',
    datos: {
      operacion: 'venta', tipo: 'lote', superficie_terreno_m2: 900,
      frente_m: 20, fondo_m: 45, en_barrio_cerrado: true, servicios: ['luz', 'agua', 'gas'],
      escritura: 'inmediata', barrio: 'barrio cerrado en Funes', localidad: 'Funes', provincia: 'Santa Fe',
      cercanias: ['a 15 minutos de Rosario', 'acceso por autopista'],
    },
  },
];

export const SISTEMA = `Sos redactor de avisos inmobiliarios para una inmobiliaria de Argentina.
Escribís en español rioplatense, claro y profesional, sin exagerar.

Reglas:
- Usá SOLO los datos recibidos. No inventes características, medidas, vistas ni servicios.
- No menciones el precio (se muestra aparte) ni direcciones exactas.
- No uses lenguaje discriminatorio ni condiciones sobre quién puede comprar o alquilar.
- Entre 80 y 130 palabras en la descripción.
- Respondé exactamente con este formato y nada más:
TÍTULO: <hasta 70 caracteres>
DESCRIPCIÓN: <texto en uno o dos párrafos>`;

export function pedido(m: Muestra): string {
  return `Redactá el aviso para esta propiedad. Datos (JSON):\n${JSON.stringify(m.datos, null, 2)}`;
}
