import 'server-only';
import { z } from 'zod';
import { CANALES_ENVIO, MAX_POR_SELECCION, REACCIONES_INTERESADO } from '@/dominio/agenda';

// Cuerpos de los pedidos de la agenda de visitas y de las propiedades enviadas.

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullish()
    .transform((v) => (v ? v : null));
const id = z.number().int().positive();
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elegí el día.');
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Elegí la hora.');
const duracion = z.number().int().min(15, 'Mínimo 15 minutos.').max(240, 'Máximo 4 horas.');

/** Día y hora en la Argentina, como los elige la pantalla. */
const franja = { fecha, hora, duracionMin: duracion };

export const NuevaVisita = z
  .object({
    personaId: id,
    oportunidadId: id.nullish().transform((v) => v ?? null),
    propiedadId: id,
    agenteId: id.nullish().transform((v) => v ?? null),
    ...franja,
    /** Ya la confirmó por teléfono: no hace falta el correo de confirmación. */
    confirmada: z.boolean().default(false),
    avisar: z.boolean().default(true),
    nota: texto(1000),
  })
  .strict();

export const AccionVisita = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('confirmar') }).strict(),
  z.object({ accion: z.literal('cancelar'), motivoId: id, nota: texto(500), avisar: z.boolean().default(true) }).strict(),
  z.object({ accion: z.literal('reprogramar'), ...franja, agenteId: id.nullish().transform((v) => v ?? null), avisar: z.boolean().default(true) }).strict(),
  z
    .object({
      accion: z.literal('resultado'),
      estado: z.enum(['realizada', 'ausente']),
      interes: z.number().int().min(1).max(5).nullish().transform((v) => v ?? null),
      notaInterna: texto(1000),
      devolucion: texto(1000),
      /** La devolución se ve en la cuenta del propietario (portal de propietarios). */
      mostrarAlDueno: z.boolean().default(true),
    })
    .strict()
    .refine((v) => v.estado === 'ausente' || v.interes !== null, { message: 'Elegí cuánto le interesó.', path: ['interes'] }),
]);

export const RespuestaVisita = z.object({ accion: z.enum(['confirmar', 'cancelar']) }).strict();

export const NuevaSeleccion = z
  .object({
    propiedades: z.array(id).min(1, 'Elegí al menos una propiedad.').max(MAX_POR_SELECCION, `Máximo ${MAX_POR_SELECCION} propiedades por envío.`),
    canal: z.enum(CANALES_ENVIO),
    mensaje: texto(1000),
  })
  .strict();

export const ReaccionSeleccion = z.object({ propiedadId: id, reaccion: z.enum(REACCIONES_INTERESADO) }).strict();
