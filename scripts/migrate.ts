// pnpm migrate  → aplica las migraciones pendientes en DB_NAME (lee .env.local y .env si existen).
import { existsSync } from 'node:fs';
import { migrar } from './migrate-lib.mjs';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda

const req = (k: string) => {
  const v = process.env[k];
  if (v === undefined) throw new Error(`Falta la variable ${k}`);
  return v;
};

migrar({
  host: req('DB_HOST'),
  port: Number(req('DB_PORT')),
  user: req('DB_USER'),
  password: req('DB_PASSWORD'),
  database: process.env.MIGRATE_DB_NAME ?? req('DB_NAME'),
}).catch((e) => {
  console.error('Error en migraciones:', e instanceof Error ? e.message : e);
  process.exit(1);
});
