import 'server-only';
import { z } from 'zod';
import { MONEDAS, OPERACIONES } from '@/dominio/propiedades';

const fecha = (msj: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, msj)
    .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), msj);

const honorarios = {
  honorariosPct: z.number().gt(0, 'Mayor que 0.').max(100, 'Hasta 100 %.').multipleOf(0.01, 'Hasta dos decimales.').nullable().default(null),
  honorariosMonto: z.number().gt(0, 'Mayor que 0.').max(999_999_999_999, 'Monto demasiado alto.').multipleOf(0.01).nullable().default(null),
  honorariosMoneda: z.enum(MONEDAS).nullable().default(null),
};

const conMoneda = <T extends { honorariosMonto: number | null; honorariosMoneda: string | null }>(d: T, ctx: z.RefinementCtx) => {
  if (d.honorariosMonto !== null && !d.honorariosMoneda) ctx.addIssue({ code: 'custom', path: ['honorariosMoneda'], message: 'Elegí la moneda del monto.' });
};

export const DatosAutorizacion = z
  .object({
    operacion: z.enum(OPERACIONES),
    exclusiva: z.boolean(),
    desde: fecha('Elegí desde cuándo rige.'),
    hasta: fecha('Elegí la fecha de vencimiento.'),
    ...honorarios,
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.hasta < d.desde) ctx.addIssue({ code: 'custom', path: ['hasta'], message: 'El vencimiento tiene que ser posterior al inicio.' });
    conMoneda(d, ctx);
  })
  .transform((d) => ({ ...d, honorariosMoneda: d.honorariosMonto === null ? null : d.honorariosMoneda }));

export const Renovacion = z
  .object({ hasta: fecha('Elegí la nueva fecha de vencimiento.'), ...honorarios })
  .strict()
  .superRefine(conMoneda)
  .transform((d) => ({ ...d, honorariosMoneda: d.honorariosMonto === null ? null : d.honorariosMoneda }));

export const AccionAutorizacion = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('corregir'), datos: DatosAutorizacion }).strict(),
  z.object({ accion: z.literal('renovar'), datos: Renovacion }).strict(),
  z.object({ accion: z.literal('revocar') }).strict(),
]);
