import 'server-only';
import { z } from 'zod';

const porcentaje = z
  .number({ error: 'Escribí un porcentaje entre 0,01 y 100.' })
  .gt(0, 'El porcentaje tiene que ser mayor que 0.')
  .max(100, 'El porcentaje no puede pasar de 100.')
  .multipleOf(0.01, 'Hasta dos decimales.')
  .nullable()
  .default(null);

export const NuevoTitular = z.object({
  personaId: z.number().int().positive(),
  porcentaje,
  principal: z.boolean().default(false),
});

export const EdicionTitular = z.object({ porcentaje, principal: z.boolean().default(false) });
