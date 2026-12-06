import 'server-only';
import { z } from 'zod';
import { LARGOS, POSICIONES_MARCA_AGUA, VARIANTES_LOGO, normalizarColor } from '@/dominio/marca';
import { CABECERAS, RADIOS } from '@/dominio/tokens-marca';

const texto = (max: number, falta: string) => z.string().trim().min(1, falta).max(max, `Máximo ${max} caracteres.`);
const descripcion = z.string().trim().max(LARGOS.descripcion, `Máximo ${LARGOS.descripcion} caracteres.`).nullable().default(null);
const color = z
  .string()
  .max(9)
  .transform(normalizarColor)
  .refine((c) => /^#[0-9A-F]{6}$/.test(c), 'Usá el formato #RRGGBB.');

/** Crear un manual: nombre, descripción y (opcional) de qué manual copiar los datos. */
export const ManualNuevo = z
  .object({
    nombre: texto(LARGOS.nombreManual, 'Escribí un nombre para el manual.'),
    descripcion,
    copiarDe: z.number().int().positive().optional(),
  })
  .strict();

export const ManualEdicion = z
  .object({ nombre: texto(LARGOS.nombreManual, 'Escribí un nombre para el manual.'), descripcion })
  .strict();

/** Datos de la versión en edición (borrador). */
export const Borrador = z
  .object({
    nombreComercial: z.string().trim().max(LARGOS.nombreComercial, `Máximo ${LARGOS.nombreComercial} caracteres.`),
    eslogan: z.string().trim().max(LARGOS.eslogan, `Máximo ${LARGOS.eslogan} caracteres.`),
    colorPrimario: color,
    colorSecundario: color,
    colorFondo: color,
    colorTexto: color,
    fuenteTitulos: z.string().max(40),
    fuenteTexto: z.string().max(40),
    radioBordes: z.enum(RADIOS),
    estiloCabecera: z.enum(CABECERAS),
    marcaAguaActiva: z.boolean(),
    marcaAguaPosicion: z.enum(POSICIONES_MARCA_AGUA),
    marcaAguaOpacidad: z.number().int().min(5, 'Entre 5 y 100.').max(100, 'Entre 5 y 100.'),
    mostrarDesarrolladoPor: z.boolean(),
  })
  .strict();

export const Archivado = z.object({ archivado: z.boolean() }).strict();

export const VarianteLogoEsquema = z.enum(VARIANTES_LOGO, { error: 'Variante de logo desconocida.' });
