import 'server-only';
import { z } from 'zod';

const opcional = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres.`).nullish().transform((v) => v || null);

const correo = (mensaje: string) =>
  z
    .string()
    .trim()
    .max(254)
    .nullish()
    .transform((v) => (v ? v.toLowerCase() : null))
    .refine((v) => v === null || z.email().safeParse(v).success, mensaje);

export const SmtpEntrada = z
  .object({
    servidor: opcional(255).refine((v) => v === null || /^[a-z0-9.-]+$/i.test(v), 'Escribí solo el nombre del servidor, por ejemplo smtp.hostinger.com.'),
    puerto: z.coerce.number({ error: 'Escribí el puerto, por ejemplo 465.' }).int('Escribí el puerto, por ejemplo 465.').min(1, 'Escribí el puerto, por ejemplo 465.').max(65535, 'El puerto va de 1 a 65535.'),
    seguro: z.boolean(),
    usuario: opcional(254),
    /** Ausente o vacía = no cambia la guardada. */
    clave: z.string().max(500).optional().transform((v) => v || undefined),
    remitenteEmail: correo('Revisá el correo remitente, por ejemplo contacto@inmobiliaria.com.ar.'),
    remitenteNombre: opcional(120),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.servidor && !d.remitenteEmail) ctx.addIssue({ code: 'custom', path: ['remitenteEmail'], message: 'Con servidor hace falta el correo remitente.' });
  });

export const PruebaCorreo = z
  .object({ para: z.string().trim().toLowerCase().min(1, 'Escribí a qué correo mandar la prueba.').max(254).pipe(z.email('Revisá el correo.')) })
  .strict();
