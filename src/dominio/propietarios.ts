// Portal de propietarios (Fase 3, bloque 5): el dueño ve sus propiedades, carga una nueva con el
// asistente (queda para revisar) y sube documentos. Nunca ve datos de los interesados.
import { z } from 'zod';
import type { EstadoPropiedad, Moneda, Operacion, Periodo } from './propiedades';

/** Qué ve el dueño en lugar del nombre interno del estado. */
export const ESTADO_PARA_DUENO: Record<EstadoPropiedad, { nombre: string; texto: string }> = {
  borrador: { nombre: 'En preparación', texto: 'Tu agente está completando los datos antes de publicarla.' },
  pendiente_revision: { nombre: 'En revisión', texto: 'La estamos revisando. Cuando esté lista la publicamos y te avisamos por correo.' },
  pendiente_tasacion: { nombre: 'A tasar', texto: 'Tu agente te va a contactar para coordinar la tasación.' },
  activa: { nombre: 'Publicada', texto: 'Está en el sitio y la pueden encontrar.' },
  reservada: { nombre: 'Reservada', texto: 'Hay una reserva en curso.' },
  en_negociacion: { nombre: 'En negociación', texto: 'Estamos negociando una oferta.' },
  pausada: { nombre: 'Pausada', texto: 'No se muestra en el sitio por ahora.' },
  vendida: { nombre: 'Vendida', texto: 'La operación está cerrada.' },
  alquilada: { nombre: 'Alquilada', texto: 'La operación está cerrada.' },
  baja: { nombre: 'Dada de baja', texto: 'Ya no está en la cartera.' },
};

export interface PropiedadDueno {
  id: number;
  codigo: string;
  titulo: string | null;
  tipo: string;
  ambientes: number | null;
  ubicacion: string;
  calle: string | null;
  altura: string | null;
  piso: string | null;
  depto: string | null;
  estado: EstadoPropiedad;
  origen: string;
  publicadaEn: string | null;
  creadoEn: string;
  responsable: { nombre: string; email: string; telefono: string | null } | null;
  operaciones: { operacion: Operacion; precio: number | null; moneda: Moneda; periodo: Periodo; precioVisible: boolean }[];
  fotos: number;
}

export interface VisitaDueno {
  inicio: string;
  estado: 'solicitada' | 'confirmada' | 'realizada' | 'cancelada' | 'ausente';
  devolucion: string | null;
}

export interface OpcionesAlta {
  tipos: { id: number; nombre: string; usaAmbientes: boolean }[];
  amenities: { id: number; nombre: string }[];
}

/** Estados en los que el dueño todavía puede sumar fotos (después las maneja el agente). */
export const ESTADOS_FOTOS_DUENO: EstadoPropiedad[] = ['borrador', 'pendiente_revision', 'pendiente_tasacion'];
export const MAX_FOTOS_DUENO = 20;

// ── Documentos privados ───────────────────────────────────────────────────────

export const TIPOS_DOCUMENTO = ['escritura', 'reglamento', 'expensas', 'impuestos', 'plano_municipal', 'otro'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];
export const NOMBRE_TIPO_DOCUMENTO: Record<TipoDocumento, string> = {
  escritura: 'Escritura',
  reglamento: 'Reglamento de copropiedad',
  expensas: 'Expensas',
  impuestos: 'Impuestos (ABL, inmobiliario)',
  plano_municipal: 'Plano municipal',
  otro: 'Otro',
};
export const MAX_DOCUMENTO = 15 * 1024 * 1024;
export const MAX_DOCUMENTOS = 30;

/** Tipo real del archivo por sus primeros bytes (no se confía en el nombre ni en lo que dice el navegador). */
export function tipoDeArchivo(b: Uint8Array): { mime: string; extension: string } | null {
  const ini = (s: number[]) => s.every((x, i) => b[i] === x);
  if (ini([0x25, 0x50, 0x44, 0x46, 0x2d])) return { mime: 'application/pdf', extension: 'pdf' };
  if (ini([0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', extension: 'jpg' };
  if (ini([0x89, 0x50, 0x4e, 0x47])) return { mime: 'image/png', extension: 'png' };
  if (ini([0x52, 0x49, 0x46, 0x46]) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { mime: 'image/webp', extension: 'webp' };
  return null;
}

/** Nombre para mostrar: sin rutas ni caracteres raros, con un largo razonable. */
export function nombreDocumento(original: string): string {
  const base = original.split(/[\\/]/).pop() ?? '';
  const limpio = base.replace(/[\u0000-\u001f<>:"|?*]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (limpio || 'Documento').slice(0, 200);
}

// ── Asistente "Publicá tu propiedad" ─────────────────────────────────────────

export const OPERACIONES_DUENO = ['venta', 'alquiler', 'alquiler_temporario'] as const;
export const PREFERENCIAS_PRECIO = ['tasar', 'propio'] as const;

const entero = (min: number, max: number) => z.number().int().min(min).max(max).nullable();
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => v || null);

export const DatosAltaDueno = z
  .object({
    operacion: z.enum(OPERACIONES_DUENO),
    tipoId: z.number().int().positive(),
    ubicacionId: z.number().int().positive(),
    calle: z.string().trim().min(2, 'Escribí la calle.').max(120),
    altura: z.string().trim().min(1, 'Escribí la altura.').max(10),
    piso: texto(10),
    depto: texto(10),
    ambientes: entero(1, 50),
    dormitorios: entero(0, 50),
    banos: entero(0, 50),
    cocheras: entero(0, 50),
    supCubierta: z.number().positive().max(100_000).nullable(),
    supTotal: z.number().positive().max(10_000_000).nullable(),
    antiguedad: entero(0, 300),
    amenities: z.array(z.number().int().positive()).max(60),
    preferencia: z.enum(PREFERENCIAS_PRECIO),
    precio: z.number().positive().max(1e12).nullable(),
    moneda: z.enum(['USD', 'ARS']),
    expensas: z.number().min(0).max(1e10).nullable(),
    descripcion: texto(3000),
    telefono: texto(40),
  })
  .strict()
  .refine((d) => d.preferencia === 'tasar' || d.precio !== null, { message: 'Escribí el precio que querés pedir o elegí que te la tasemos.', path: ['precio'] })
  .refine((d) => d.supTotal === null || d.supCubierta === null || d.supTotal >= d.supCubierta, { message: 'La superficie total no puede ser menor que la cubierta.', path: ['supTotal'] });
export type AltaDueno = z.infer<typeof DatosAltaDueno>;

/** "1.200" o "85,5" (como se escribe acá) → número; vacío → null; lo que no es número → NaN. */
export function aNumero(s: string): number | null {
  const t = s.trim().replace(/\s/g, '').replace(/^(US\$|U\$S|\$)/i, '');
  if (!t) return null;
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t;
  return /^\d+(\.\d+)?$/.test(normal) ? Number(normal) : Number.NaN;
}

/** Dirección en una línea para comparar duplicados: sin mayúsculas, acentos ni espacios de más. */
export function claveDireccion(d: { calle: string | null; altura: string | null; piso?: string | null; depto?: string | null }): string {
  const n = (s: string | null | undefined) =>
    (s ?? '')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/\b(av|avda|avenida|calle|pje|pasaje)\b\.?/g, '')
      .replace(/[^a-z0-9]+/g, '');
  return [n(d.calle), n(d.altura), n(d.piso), n(d.depto)].join('|');
}
