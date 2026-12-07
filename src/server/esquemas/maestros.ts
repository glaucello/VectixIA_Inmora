import 'server-only';
import { z } from 'zod';
import { GRUPOS_AMENITY, LARGOS_MAESTROS as L, TIPOS_MOTIVO } from '@/dominio/maestros';

const nombre = (max: number) => z.string().trim().min(1, 'Escribí un nombre.').max(max, `Máximo ${max} caracteres.`);
const orden = z.number().int().min(0, 'Usá un número de 0 a 999.').max(999, 'Usá un número de 0 a 999.');

export const DatosTipo = z.object({ nombre: nombre(L.tipo), orden, usaAmbientes: z.boolean(), activo: z.boolean() }).strict();
export const DatosAmenity = z.object({ nombre: nombre(L.amenity), grupo: z.enum(GRUPOS_AMENITY), esFiltro: z.boolean(), orden, activo: z.boolean() }).strict();
export const DatosMotivo = z.object({ tipo: z.enum(TIPOS_MOTIVO), nombre: nombre(L.motivo), orden, activo: z.boolean() }).strict();

const coordenada = (min: number, max: number) => z.number().min(min).max(max).nullable().default(null);
export const UbicacionNueva = z
  .object({
    padreId: z.number().int().positive(),
    tipo: z.enum(['localidad', 'barrio', 'sub_barrio']),
    nombre: nombre(L.ubicacion),
    // Argentina continental e insular, con margen.
    lat: coordenada(-56, -21),
    lon: coordenada(-74, -53),
  })
  .strict();
export const UbicacionEdicion = z.object({ nombre: nombre(L.ubicacion), activa: z.boolean() }).strict();

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida.').refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Fecha inválida.');
export const CotizacionManual = z
  .object({ fecha, tasa: z.number({ error: 'Escribí la cotización.' }).positive('Tiene que ser mayor a cero.').max(10_000_000, 'Revisá el valor.') })
  .strict();
export const QuitarManual = z.object({ fecha }).strict();
