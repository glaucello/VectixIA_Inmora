import 'server-only';
import { z } from 'zod';

/** Paso del login con contraseña temporal: elegir la propia. */
export const ClaveNueva = z.object({ nueva: z.string().min(1, 'Escribí la contraseña nueva.').max(200) });

/** Mi cuenta: cambiar la contraseña. */
export const CambioClave = z.object({
  actual: z.string().min(1, 'Escribí tu contraseña actual.').max(200),
  nueva: z.string().min(1, 'Escribí la contraseña nueva.').max(200),
});

/** "Olvidé mi contraseña" del panel. */
export const PedidoRecuperacion = z.object({ email: z.string().trim().min(1, 'Escribí tu correo.').max(254).pipe(z.email('Revisá el correo.')) }).strict();

export const RecuperacionClave = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/, 'El enlace no es válido.'),
    nueva: z.string().min(1, 'Escribí la contraseña nueva.').max(200),
  })
  .strict();
