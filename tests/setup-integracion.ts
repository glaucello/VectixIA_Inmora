import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll } from 'vitest';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda
// Toda la batería corre contra la base de pruebas, nunca contra la de desarrollo.
process.env.DB_NAME = process.env.DB_TEST_NAME ?? 'inmora_test';
process.env.APP_URL = 'http://localhost:3000';
// Adjuntos de prueba en una carpeta temporal, nunca en la carpeta real.
process.env.UPLOADS_DIR = mkdtempSync(path.join(tmpdir(), 'inmora-adjuntos-'));

afterAll(async () => {
  const { cerrarPool } = await import('@/server/db');
  await cerrarPool();
});
