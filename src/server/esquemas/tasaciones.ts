import 'server-only';
import { z } from 'zod';
import { MONEDAS } from '@/dominio/propiedades';
import { AJUSTE_MAXIMO, OPERACIONES_TASACION } from '@/dominio/tasaciones';

// Cuerpos de los pedidos de tasaciones (bloque 8).

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullish()
    .transform((v) => (v ? v : null));
const obligatorio = (max: number, mensaje: string) => z.string().trim().min(1, mensaje).max(max, `Máximo ${max} caracteres.`);
const id = z.number().int().positive();
const idOpcional = id.nullish().transform((v) => v ?? null);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elegí el día.');
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Elegí la hora.');
const duracion = z.number().int().min(15, 'Mínimo 15 minutos.').max(240, 'Máximo 4 horas.');
const monto = z.number().positive('Tiene que ser mayor a cero.').max(999_999_999_999, 'Revisá el valor.');
const montoOpcional = monto.nullish().transform((v) => v ?? null);
const superficie = z.number().positive('Tiene que ser mayor a cero.').max(9_999_999, 'Revisá la superficie.');
const ajuste = z
  .number()
  .min(-AJUSTE_MAXIMO, `Entre -${AJUSTE_MAXIMO}% y +${AJUSTE_MAXIMO}%.`)
  .max(AJUSTE_MAXIMO, `Entre -${AJUSTE_MAXIMO}% y +${AJUSTE_MAXIMO}%.`)
  .nullish()
  .transform((v) => (v ? Math.round(v * 100) / 100 : null));

export const AgendarTasacion = z
  .object({
    operacion: z.enum(OPERACIONES_TASACION),
    fecha,
    hora,
    duracionMin: duracion,
    tasadorId: idOpcional,
    moneda: z.enum(MONEDAS).default('USD'),
    valorPretendido: montoOpcional,
    propiedad: z
      .object({
        tipoId: z.number().int().positive('Elegí el tipo.'),
        ubicacionId: z.number().int().positive('Elegí el barrio o la localidad de la lista.'),
        calle: obligatorio(120, 'Escribí la calle.'),
        altura: texto(10),
        piso: texto(10),
        depto: texto(10),
        supCubierta: superficie.nullish().transform((v) => v ?? null),
        ambientes: z.number().int().min(1).max(50).nullish().transform((v) => v ?? null),
      })
      .strict()
      .nullish()
      .transform((v) => v ?? null),
  })
  .strict();

export const NuevoComparable = z.discriminatedUnion('origen', [
  z.object({ origen: z.literal('cartera'), propiedadId: id, ajustePct: ajuste }).strict(),
  z
    .object({
      origen: z.literal('externo'),
      descripcion: obligatorio(300, 'Describí el comparable (por ejemplo, "Depto 3 amb. con balcón").'),
      fuente: texto(120),
      direccion: texto(200),
      supCubierta: superficie,
      precio: monto,
      moneda: z.enum(MONEDAS),
      esCierre: z.boolean().default(false),
      ajustePct: ajuste,
    })
    .strict(),
]);

export const AjusteComparable = z.object({ ajustePct: ajuste }).strict();

const valor = montoOpcional;
export const AccionTasacion = z.discriminatedUnion('accion', [
  z
    .object({
      accion: z.literal('valores'),
      moneda: z.enum(MONEDAS),
      supReferencia: superficie.nullish().transform((v) => v ?? null),
      tipoCambio: montoOpcional,
      valorPretendido: valor,
      valorMinimo: valor,
      valorSugerido: valor,
      valorMaximo: valor,
      conclusiones: texto(4000),
    })
    .strict()
    .superRefine((d, ctx) => {
      const v = [d.valorMinimo, d.valorSugerido, d.valorMaximo];
      const cargados = v.filter((x) => x !== null).length;
      if (cargados > 0 && cargados < 3) {
        for (const [i, k] of (['valorMinimo', 'valorSugerido', 'valorMaximo'] as const).entries()) {
          if (v[i] === null) ctx.addIssue({ code: 'custom', path: [k], message: 'Completá los tres valores (o ninguno).' });
        }
      }
      if (cargados === 3 && !(d.valorMinimo! <= d.valorSugerido! && d.valorSugerido! <= d.valorMaximo!)) {
        ctx.addIssue({ code: 'custom', path: ['valorSugerido'], message: 'El sugerido tiene que estar entre el mínimo y el máximo.' });
      }
    }),
  z.object({ accion: z.literal('reprogramar'), fecha, hora, duracionMin: duracion, tasadorId: idOpcional }).strict(),
  z.object({ accion: z.literal('cancelar'), motivo: texto(500) }).strict(),
]);
