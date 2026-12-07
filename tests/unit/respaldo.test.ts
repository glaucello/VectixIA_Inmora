// Formato cifrado de los respaldos (.inmrsp): ida y vuelta, integridad y clave.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { abrirRespaldo, armarManifiesto, escribirRespaldo, leerClave, nuevaClave } from '../../scripts/respaldo/formato';

const dir = () => mkdtempSync(path.join(tmpdir(), 'inmora-formato-'));

async function respaldoDePrueba(clave: Buffer) {
  const d = dir();
  const sql = path.join(d, 'base.sql');
  const logo = path.join(d, 'logo.png');
  const vacio = path.join(d, 'vacio.txt');
  writeFileSync(sql, 'CREATE TABLE x (id INT);\n'.repeat(5000)); // más de un bloque de gzip
  writeFileSync(logo, Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * 7) % 256)));
  writeFileSync(vacio, '');
  const entradas = [
    { nombre: 'base.sql', ruta: sql },
    { nombre: 'archivos/marca/logo.png', ruta: logo },
    { nombre: 'archivos/vacio.txt', ruta: vacio },
  ];
  const m = await armarManifiesto({ creadoEn: new Date().toISOString(), base: 'prueba', esquema: '012_x.sql', version: '0.1.0' }, entradas);
  const archivo = path.join(d, 'r.inmrsp');
  await escribirRespaldo(archivo, clave, m, entradas);
  return { archivo, sql, logo, m };
}

describe('formato de respaldo', () => {
  it('ida y vuelta: mismo contenido y manifiesto', async () => {
    const clave = leerClave(nuevaClave());
    const { archivo, sql, logo, m } = await respaldoDePrueba(clave);
    expect(readFileSync(archivo).subarray(0, 8).toString()).toBe('INMRSP01');
    // Cifrado: el texto del volcado no aparece en el archivo.
    expect(readFileSync(archivo).includes(Buffer.from('CREATE TABLE'))).toBe(false);
    const salida = dir();
    const abierto = await abrirRespaldo(archivo, clave, salida);
    expect(abierto).toEqual(m);
    expect(readFileSync(path.join(salida, 'base.sql'))).toEqual(readFileSync(sql));
    expect(readFileSync(path.join(salida, 'archivos', 'marca', 'logo.png'))).toEqual(readFileSync(logo));
    expect(readFileSync(path.join(salida, 'archivos', 'vacio.txt')).length).toBe(0);
  });

  it('con otra clave no abre', async () => {
    const { archivo } = await respaldoDePrueba(leerClave(nuevaClave()));
    await expect(abrirRespaldo(archivo, leerClave(nuevaClave()), dir())).rejects.toThrow(/clave no es la de este respaldo/);
  });

  it('un byte cambiado en cualquier parte hace fallar la apertura', async () => {
    const clave = leerClave(nuevaClave());
    const { archivo } = await respaldoDePrueba(clave);
    const original = readFileSync(archivo);
    for (const pos of [10, 40, Math.floor(original.length / 2), original.length - 3]) {
      const roto = Buffer.from(original);
      roto[pos] = roto[pos]! ^ 0x01;
      writeFileSync(archivo, roto);
      await expect(abrirRespaldo(archivo, clave, dir())).rejects.toThrow();
    }
  });

  it('rechaza archivos que no son respaldos y claves mal formadas', async () => {
    const d = dir();
    writeFileSync(path.join(d, 'otro.inmrsp'), Buffer.alloc(100, 1));
    await expect(abrirRespaldo(path.join(d, 'otro.inmrsp'), leerClave(nuevaClave()), d)).rejects.toThrow(/No es un respaldo/);
    expect(() => leerClave(undefined)).toThrow(/RESPALDO_CLAVE/);
    expect(() => leerClave('corta')).toThrow(/RESPALDO_CLAVE/);
  });

  it('no acepta nombres de entrada que salgan de la carpeta', async () => {
    const d = dir();
    writeFileSync(path.join(d, 'a'), 'x');
    await expect(armarManifiesto({ creadoEn: '', base: 'b', esquema: null, version: '' }, [{ nombre: '../fuera', ruta: path.join(d, 'a') }])).rejects.toThrow(/inválido/);
  });
});
