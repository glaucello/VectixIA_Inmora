import 'server-only';
import { z } from 'zod';
import { ALCANCES } from '@/dominio/permisos';
import { LARGOS_USUARIO as L } from '@/dominio/usuarios';

const opcional = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`).nullable().default(null);

export const DatosUsuario = z
  .object({
    nombre: z.string().trim().min(1, 'Escribí el nombre y apellido.').max(L.nombre, `Máximo ${L.nombre} caracteres.`),
    email: z.string().trim().toLowerCase().max(L.email).pipe(z.email('Escribí un correo válido.')),
    telefono: opcional(L.telefono),
    matricula: opcional(L.matricula),
    sucursalId: z.number().int().positive('Elegí una sucursal.'),
    roles: z.array(z.string().max(40)).min(1, 'Elegí al menos un rol.').max(20),
  })
  .strict();

export const Activo = z.object({ activo: z.boolean() }).strict();

export const DatosRol = z
  .object({
    nombre: z.string().trim().min(1, 'Escribí un nombre para el rol.').max(L.nombreRol, `Máximo ${L.nombreRol} caracteres.`),
    descripcion: opcional(L.descripcionRol),
    permisos: z.array(z.object({ permiso: z.string().max(60), alcance: z.enum(ALCANCES) }).strict()).max(200),
  })
  .strict();
