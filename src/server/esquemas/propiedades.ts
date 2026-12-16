import 'server-only';
import { z } from 'zod';
import {
  CONSERVACIONES,
  DISPOSICIONES,
  ESTADOS_PROPIEDAD,
  LARGOS_PROPIEDAD as L,
  MONEDAS,
  OPERACIONES,
  ORIENTACIONES,
  PERIODOS,
  POR_PAGINA,
  UBICACIONES_PUBLICAS,
} from '@/dominio/propiedades';

/** Texto opcional: vacío cuenta como "sin dato". */
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullable()
    .default(null)
    .transform((v) => (v ? v : null));
const entero = (max: number) => z.number().int('Tiene que ser un número entero.').min(0, 'No puede ser negativo.').max(max, `Máximo ${max}.`).nullable().default(null);
const superficie = (max: number) => z.number().min(0, 'No puede ser negativa.').max(max, 'Revisá la superficie.').nullable().default(null);
const monto = z.number().positive('Tiene que ser mayor a cero.').max(999_999_999_999, 'Revisá el monto.').nullable().default(null);
const url = z
  .string()
  .trim()
  .max(L.url)
  .refine((v) => v === '' || /^https:\/\/[^\s]+$/.test(v), 'Tiene que ser una dirección https://')
  .nullable()
  .default(null)
  .transform((v) => (v ? v : null));
const id = z.number().int().positive();

export const OperacionPropiedad = z
  .object({
    operacion: z.enum(OPERACIONES),
    precio: monto,
    moneda: z.enum(MONEDAS),
    precioVisible: z.boolean().default(true),
    periodo: z.enum(PERIODOS),
    publicada: z.boolean().default(true),
    condiciones: texto(L.condiciones),
  })
  .strict();

export const DatosPropiedad = z
  .object({
    tipoId: id,
    ubicacionId: id,
    titulo: texto(L.titulo),
    descripcion: texto(L.descripcion),
    calle: texto(L.calle),
    altura: texto(L.altura),
    piso: texto(L.piso),
    depto: texto(L.depto),
    entreCalles: texto(L.entreCalles),
    codigoPostal: texto(L.codigoPostal),
    ubicacionPublica: z.enum(UBICACIONES_PUBLICAS).default('aproximada'),
    ambientes: entero(50),
    dormitorios: entero(50),
    banos: entero(50),
    toilettes: entero(50),
    cocheras: entero(200),
    supTotal: superficie(99_999_999),
    supCubierta: superficie(99_999_999),
    supSemicubierta: superficie(99_999_999),
    supTerreno: superficie(9_999_999_999),
    aEstrenar: z.boolean().default(false),
    antiguedad: entero(300),
    disposicion: z.enum(DISPOSICIONES).nullable().default(null),
    orientacion: z.enum(ORIENTACIONES).nullable().default(null),
    conservacion: z.enum(CONSERVACIONES).nullable().default(null),
    expensas: monto,
    expensasExtra: monto,
    monedaExpensas: z.enum(MONEDAS).nullable().default(null),
    captadorId: id.nullable().default(null),
    responsableId: id.nullable().default(null),
    destacada: z.boolean().default(false),
    videoUrl: url,
    tour360Url: url,
    operaciones: z
      .array(OperacionPropiedad)
      .min(1, 'Elegí al menos una operación: venta, alquiler o temporario.')
      .max(3)
      .refine((ops) => new Set(ops.map((o) => o.operacion)).size === ops.length, 'Cada operación va una sola vez.'),
    amenities: z.array(id).max(200).default([]),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.supCubierta !== null && d.supTotal !== null && d.supCubierta > d.supTotal) {
      ctx.addIssue({ code: 'custom', path: ['supCubierta'], message: 'La cubierta no puede superar la total.' });
    }
    if ((d.expensas !== null || d.expensasExtra !== null) && d.monedaExpensas === null) {
      ctx.addIssue({ code: 'custom', path: ['monedaExpensas'], message: 'Elegí la moneda de las expensas.' });
    }
    if (d.aEstrenar && d.antiguedad) ctx.addIssue({ code: 'custom', path: ['antiguedad'], message: 'A estrenar no lleva antigüedad.' });
  });

export const CambioEstado = z
  .object({
    estado: z.enum(ESTADOS_PROPIEDAD),
    motivoId: id.nullable().default(null),
    comentario: texto(L.comentario),
  })
  .strict();

export const Ubicacion = z
  .object({
    lat: z.number().min(-56).max(-21),
    lon: z.number().min(-74).max(-53),
  })
  .strict();

export const FiltrosPropiedades = z.object({
  q: z.string().trim().max(80).optional(),
  estado: z.enum(ESTADOS_PROPIEDAD).optional(),
  operacion: z.enum(OPERACIONES).optional(),
  agente: z.coerce.number().int().positive().optional(),
  pagina: z.coerce.number().int().min(1).max(10_000).optional(),
});

export const AccionMasiva = z.object({
  ids: z.array(id).min(1, 'Elegí al menos una propiedad.').max(POR_PAGINA, `Como máximo ${POR_PAGINA} propiedades por vez.`),
  cambio: z.discriminatedUnion('accion', [
    z.object({ accion: z.literal('estado'), estado: z.enum(ESTADOS_PROPIEDAD), motivoId: id.nullable().default(null), comentario: texto(L.comentario) }).strict(),
    z.object({ accion: z.literal('responsable'), responsableId: id.nullable() }).strict(),
  ]),
}).strict();
