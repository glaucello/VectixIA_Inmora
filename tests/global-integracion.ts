// Antes de la batería de integración: vacía la base de pruebas y aplica las migraciones desde cero.
import { existsSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { migrar, seguridadConexion } from '../scripts/migrate-lib.mjs';

export default async function setup() {
  for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda
  const base = process.env.DB_TEST_NAME ?? 'inmora_test';
  if (base === process.env.DB_NAME) throw new Error('DB_TEST_NAME no puede ser la misma base que DB_NAME.');
  const datos = {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? '',
    password: process.env.DB_PASSWORD ?? '',
  };
  const cx = await mysql.createConnection({ ...datos, ...seguridadConexion(datos.host), database: base });
  await cx.query('SET FOREIGN_KEY_CHECKS = 0');
  const [tablas] = await cx.query('SHOW TABLES');
  for (const t of tablas as Record<string, string>[]) {
    await cx.query(`DROP TABLE \`${Object.values(t)[0]}\``);
  }
  await cx.query('SET FOREIGN_KEY_CHECKS = 1');
  await cx.end();
  await migrar({ ...datos, database: base, log: () => {} });
}
