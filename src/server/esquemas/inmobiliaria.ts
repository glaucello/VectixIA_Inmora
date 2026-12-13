import 'server-only';
import { z } from 'zod';
import { LARGOS_INMOBILIARIA as L, normalizarCuit, normalizarWhatsapp } from '@/dominio/inmobiliaria';
import { claveTelefono } from '@/dominio/telefono';

/** Texto opcional: vacío se guarda como null. */
const opcional = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres.`).nullable().transform((v) => v || null);

/** Dato opcional que se guarda normalizado, o se rechaza si no es válido. */
const normalizado = (max: number, normalizar: (v: string) => string | null, mensaje: string) =>
  opcional(max).transform((v, ctx) => {
    if (v === null) return null;
    const n = normalizar(v);
    if (n === null) ctx.addIssue({ code: 'custom', message: mensaje });
    return n;
  });

export const DatosInmobiliaria = z
  .object({
    razonSocial: opcional(L.razonSocial),
    cuit: normalizado(20, normalizarCuit, 'Revisá el CUIT: los números no coinciden con el dígito verificador.'),
    domicilio: opcional(L.domicilio),
    // El teléfono se muestra como lo escriben; solo se revisa que se pueda marcar.
    telefono: normalizado(L.telefono, (v) => (claveTelefono(v) ? v : null), 'Escribí el teléfono con código de área, por ejemplo 221 444-5566.'),
    whatsapp: normalizado(L.telefono, normalizarWhatsapp, 'Escribí el celular con código de área, por ejemplo 221 444-5566.'),
    email: normalizado(L.email, (v) => (z.email().safeParse(v).success ? v.toLowerCase() : null), 'Revisá el correo, por ejemplo info@inmobiliaria.com.ar.'),
    textoLegal: opcional(L.textoLegal),
  })
  .strict();

const obligatorio = (max: number, falta: string) => z.string().trim().min(1, falta).max(max, `Máximo ${max} caracteres.`);

export const DatosMatriculado = z
  .object({
    nombre: obligatorio(L.nombre, 'Escribí el nombre y apellido.'),
    matricula: obligatorio(L.matricula, 'Escribí el número de matrícula.'),
    colegio: opcional(L.colegio),
    jurisdiccion: opcional(L.jurisdiccion),
    principal: z.boolean(),
    activo: z.boolean(),
  })
  .strict();
