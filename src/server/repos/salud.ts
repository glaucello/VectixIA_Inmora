import 'server-only';
import { fila, type Ejecutor } from './tipos';

export async function versionEsquema(ex: Ejecutor): Promise<string | null> {
  const r = await fila<{ version: string }>(ex, 'SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1');
  return r?.version ?? null;
}
