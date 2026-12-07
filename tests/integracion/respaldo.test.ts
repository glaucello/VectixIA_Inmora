// Respaldo y restauración de punta a punta contra inmora_test (requiere mysqldump y mysql).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { leerClave, nuevaClave } from '../../scripts/respaldo/formato';
import { binario } from '../../scripts/respaldo/mysql';
import { respaldar, restaurar } from '../../scripts/respaldo/operaciones';
import { consulta } from './ayudas';

const hayCliente = (() => {
  try {
    binario('mysqldump');
    binario('mysql');
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hayCliente)('respaldos', () => {
  it('respalda, detecta cambios y restaura la base y los archivos tal como estaban', async () => {
    const conexion = { host: process.env.DB_HOST!, port: Number(process.env.DB_PORT), user: process.env.DB_USER!, password: process.env.DB_PASSWORD! };
    const base = process.env.DB_NAME!;
    const clave = leerClave(nuevaClave());
    const uploads = process.env.UPLOADS_DIR!;
    mkdirSync(path.join(uploads, 'marca'), { recursive: true });
    mkdirSync(path.join(uploads, 'correos-locales'), { recursive: true });
    writeFileSync(path.join(uploads, 'marca', 'logo-prueba.png'), 'logo');
    writeFileSync(path.join(uploads, 'correos-locales', 'secreto.eml'), 'enlace con token');
    const destino = mkdtempSync(path.join(tmpdir(), 'inmora-respaldos-'));

    const [antes] = await consulta<{ n: number }>('SELECT COUNT(*) AS n FROM usuarios');
    const r = await respaldar({ conexion, base, carpetaArchivos: uploads, destino, clave, conservar: 2 });
    expect(path.basename(r.archivo)).toMatch(new RegExp(`^inmora-${base}-\\d{8}-\\d{6}\\.inmrsp$`));
    expect(r.manifiesto.esquema).toMatch(/^\d{3}_.+\.sql$/);
    const nombres = r.manifiesto.entradas.map((e) => e.nombre);
    expect(nombres).toContain('archivos/marca/logo-prueba.png');
    expect(nombres.some((n) => n.includes('correos-locales'))).toBe(false); // los .eml no se respaldan

    // Cambios después del respaldo.
    await consulta("UPDATE usuarios SET nombre = 'CAMBIADO' WHERE id = (SELECT id FROM (SELECT MIN(id) AS id FROM usuarios) x)");
    await consulta("INSERT INTO usuarios (email, nombre, password_hash) VALUES (?, 'Posterior', 'x')", [`posterior${Date.now()}@ejemplo.com`]);

    // Sin --reemplazar no pisa una base con datos.
    await expect(restaurar({ archivo: r.archivo, clave, conexion, base })).rejects.toThrow(/ya tiene tablas/);
    const restaurados = mkdtempSync(path.join(tmpdir(), 'inmora-restaurados-'));
    const res = await restaurar({ archivo: r.archivo, clave, conexion, base, carpetaArchivos: restaurados, reemplazar: true });
    expect(res.esquema).toBe(r.manifiesto.esquema);
    expect(res.tablas).toBeGreaterThan(100);
    const [despues] = await consulta<{ n: number }>('SELECT COUNT(*) AS n FROM usuarios');
    expect(despues!.n).toBe(antes!.n);
    expect((await consulta("SELECT id FROM usuarios WHERE nombre = 'CAMBIADO'")).length).toBe(0);
    expect(readFileSync(path.join(restaurados, 'marca', 'logo-prueba.png'), 'utf8')).toBe('logo');

    // Retención: con conservar = 2 quedan los dos más nuevos.
    for (let i = 0; i < 2; i++) {
      await new Promise((ok) => setTimeout(ok, 1100)); // nombres con segundos distintos
      await respaldar({ conexion, base, carpetaArchivos: uploads, destino, clave, conservar: 2 });
    }
    const quedan = readdirSync(destino).filter((f) => f.endsWith('.inmrsp'));
    expect(quedan.length).toBe(2);
    expect(quedan).not.toContain(path.basename(r.archivo));
  });
});
