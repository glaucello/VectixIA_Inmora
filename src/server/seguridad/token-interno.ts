import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';

/**
 * Endpoints internos (cron de hPanel, descarga de backups): Bearer con un token de 32+ caracteres
 * que vive en las variables del sitio. Comparación en tiempo constante. Sin token válido, la ruta
 * responde 404 para no revelar que existe.
 */
export function tokenValido(req: NextRequest, variable: 'CRON_TOKEN' | 'BACKUP_TOKEN'): boolean {
  const esperado = process.env[variable] ?? '';
  const recibido = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  return esperado.length >= 32 && recibido.length === esperado.length && timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
}
