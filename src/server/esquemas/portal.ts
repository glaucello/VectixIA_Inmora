import 'server-only';
import { z } from 'zod';

const email = z.string().trim().min(1, 'Escribí tu correo.').max(254).pipe(z.email('Revisá el correo.'));
const token = z.string().regex(/^[A-Za-z0-9_-]{20,100}$/, 'El enlace no es válido.');
const claveNueva = z.string().min(10, 'Usá al menos 10 caracteres.').max(200);

export const Registro = z
  .object({
    nombre: z.string().trim().min(1, 'Escribí tu nombre.').max(100),
    apellido: z.string().trim().max(100).nullish(),
    email,
    clave: claveNueva,
    aceptaPolitica: z.literal(true, 'Para crear la cuenta tenés que aceptar la política de privacidad.'),
    aceptaComunicaciones: z.boolean().default(false),
  })
  .strict();

export const Ingreso = z.object({ email: z.string().trim().max(254), clave: z.string().min(1).max(200) }).strict();
export const SoloEmail = z.object({ email }).strict();
export const ConToken = z.object({ token }).strict();
export const NuevaClave = z.object({ token, clave: claveNueva }).strict();
