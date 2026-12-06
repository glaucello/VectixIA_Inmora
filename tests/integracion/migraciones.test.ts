import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { migrar } from '../../scripts/migrate-lib.mjs';
import { consulta } from './ayudas';

const datos = () => ({
  host: process.env.DB_HOST!,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER!,
  password: process.env.DB_PASSWORD!,
  database: process.env.DB_NAME!,
  log: () => {},
});

describe('migraciones', () => {
  it('desde cero quedan registradas y las tablas usan utf8mb4 + InnoDB', async () => {
    const aplicadas = await consulta<{ version: string }>('SELECT version FROM schema_migrations ORDER BY version');
    expect(aplicadas.map((a) => a.version)).toContain('001_seguridad.sql');
    const tablas = await consulta<{ TABLE_NAME: string; ENGINE: string; TABLE_COLLATION: string }>(
      `SELECT TABLE_NAME, ENGINE, TABLE_COLLATION FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> 'schema_migrations'`,
    );
    expect(tablas.length).toBe(130);
    for (const t of tablas) {
      expect(t.ENGINE).toBe('InnoDB');
      expect(t.TABLE_COLLATION).toMatch(/^utf8mb4/);
    }
  });

  it('las fechas que pone MySQL (DEFAULT CURRENT_TIMESTAMP) quedan en UTC', async () => {
    const [r] = await consulta<{ ahora: Date; zona: string }>("SELECT CURRENT_TIMESTAMP(3) AS ahora, @@session.time_zone AS zona");
    expect(r!.zona).toBe('+00:00');
    expect(Math.abs(r!.ahora.getTime() - Date.now())).toBeLessThan(60_000);
  });

  it('volver a correrlas no aplica nada (idempotente)', async () => {
    expect(await migrar(datos())).toEqual([]);
  });

  it('detecta una migración editada después de aplicarse', async () => {
    const carpeta = mkdtempSync(path.join(tmpdir(), 'inmora-mig-'));
    const original = readFileSync('db/migraciones/001_seguridad.sql', 'utf8');
    writeFileSync(path.join(carpeta, '001_seguridad.sql'), `${original}\n-- editada`);
    await expect(migrar({ ...datos(), carpeta })).rejects.toThrow(/cambió después de aplicarse/);
  });
});
