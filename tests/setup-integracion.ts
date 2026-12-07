import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, vi } from 'vitest';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda
// Toda la batería corre contra la base de pruebas, nunca contra la de desarrollo.
process.env.DB_NAME = process.env.DB_TEST_NAME ?? 'inmora_test';
process.env.APP_URL = 'http://localhost:3000';
// Adjuntos de prueba en una carpeta temporal, nunca en la carpeta real.
process.env.UPLOADS_DIR = mkdtempSync(path.join(tmpdir(), 'inmora-adjuntos-'));

// Sin internet: ninguna prueba consulta servicios externos (dólar MEP, etc.). La que los necesita
// los simula con vi.stubGlobal('fetch', …) o pasando su propia función.
beforeEach(() => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('Las pruebas no salen a internet.')));
});

afterAll(async () => {
  const { cerrarPool } = await import('@/server/db');
  await cerrarPool();
});
