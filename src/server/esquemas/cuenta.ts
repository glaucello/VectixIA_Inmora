import 'server-only';
import { z } from 'zod';

/** Paso del login con contraseña temporal: elegir la propia. */
export const ClaveNueva = z.object({ nueva: z.string().min(1, 'Escribí la contraseña nueva.').max(200) });

/** Mi cuenta: cambiar la contraseña. */
export const CambioClave = z.object({
  actual: z.string().min(1, 'Escribí tu contraseña actual.').max(200),
  nueva: z.string().min(1, 'Escribí la contraseña nueva.').max(200),
});
