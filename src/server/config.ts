import 'server-only';
import { z } from 'zod';

const secreto = z.string().min(32, 'debe tener al menos 32 caracteres');

const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.string().url().optional(),
  /** API de Zernio (WhatsApp e Instagram). Se cambia solo en las pruebas. */
  ZERNIO_API_URL: z.string().url().default('https://zernio.com/api/v1'),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive(),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  JWT_ACCESS_SECRET: secreto,
  JWT_REFRESH_SECRET: secreto,
  /** Clave pública de MapTiler para el mapa del portal (restringida por dominio). Sin ella, el portal no muestra mapa. */
  MAPTILER_KEY: z.string().regex(/^[A-Za-z0-9_-]{10,100}$/, 'formato de clave inválido').optional().or(z.literal('').transform(() => undefined)),
  /** OAuth de Google para "Ingresar con Google" en el portal. Sin las dos, el botón no aparece. */
  GOOGLE_CLIENT_ID: z.string().regex(/\.apps\.googleusercontent\.com$/, 'no parece un client ID de Google').optional().or(z.literal('').transform(() => undefined)),
  GOOGLE_CLIENT_SECRET: z.string().min(10).optional().or(z.literal('').transform(() => undefined)),
  MFA_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'debe ser una clave de 32 bytes en base64'),
});

export type Config = z.infer<typeof esquema>;

let cache: Config | null = null;

/** Lee y valida las variables de entorno la primera vez que se necesitan (no en el build). */
export function config(): Config {
  if (cache) return cache;
  const r = esquema.safeParse(process.env);
  if (!r.success) {
    const detalle = r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuración inválida en variables de entorno: ${detalle}`);
  }
  cache = r.data;
  return cache;
}

export const esProduccion = () => process.env.NODE_ENV === 'production';
