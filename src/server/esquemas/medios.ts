import 'server-only';
import { z } from 'zod';
import { LARGO_TEXTO_ALTERNATIVO, MOVIMIENTOS_LLAVE, TIPOS_MEDIO } from '@/dominio/medios';

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullable()
    .default(null)
    .transform((v) => (v ? v : null));
const id = z.number().int().positive();

// ── Fotos ──
export const TipoMedio = z.enum(TIPOS_MEDIO);
export const TextoAlternativo = texto(LARGO_TEXTO_ALTERNATIVO);
export const OrdenMedios = z.strictObject({ ids: z.array(id).max(100) });
export const EdicionMedio = z
  .strictObject({ textoAlternativo: texto(LARGO_TEXTO_ALTERNATIVO).optional(), portada: z.literal(true).optional() })
  .refine((d) => d.textoAlternativo !== undefined || d.portada, 'No hay nada para cambiar.');

// ── Llaves ──
export const DatosLlave = z.strictObject({
  codigo: z
    .string()
    .trim()
    .min(1, 'Escribí el número de llavero.')
    .max(20, 'Máximo 20 caracteres.'),
  descripcion: texto(200),
});

export const MovimientoLlave = z
  .strictObject({
    tipo: z.enum(MOVIMIENTOS_LLAVE),
    usuarioId: id.nullable().default(null),
    tercero: texto(120),
    devolucionPrevista: z.iso.datetime({ offset: true, error: 'Fecha y hora inválidas.' }).nullable().default(null),
    comentario: texto(300),
  })
  .superRefine((d, ctx) => {
    if (d.tipo === 'retiro' && !d.usuarioId && !d.tercero) ctx.addIssue({ code: 'custom', path: ['usuarioId'], message: 'Indicá quién la retira: alguien del equipo o una persona de afuera.' });
    if (d.usuarioId && d.tercero) ctx.addIssue({ code: 'custom', path: ['tercero'], message: 'Elegí alguien del equipo o escribí una persona de afuera, no las dos cosas.' });
    if (d.tipo !== 'retiro' && d.devolucionPrevista) ctx.addIssue({ code: 'custom', path: ['devolucionPrevista'], message: 'La devolución prevista solo va en un retiro.' });
  });
