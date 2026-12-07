// Importación: lectura de CSV y Excel sin librerías, encabezados flexibles y números a la argentina.
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { leerMoneda, leerNumero, mapearEncabezados, normalizarEncabezado, plantillaCsv } from '@/dominio/importacion';
import { ErrorArchivo, leerCsv, leerPlanilla, MAX_FILAS } from '@/server/importacion/archivo';

/** ZIP mínimo (deflate) con su directorio central, como lo guarda Excel. */
function zip(archivos: Record<string, string>): Buffer {
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let offset = 0;
  for (const [nombre, texto] of Object.entries(archivos)) {
    const crudo = Buffer.from(texto, 'utf8');
    const comp = deflateRawSync(crudo);
    const n = Buffer.from(nombre, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(crudo.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(crudo.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locales.push(local, n, comp);
    centrales.push(central, n);
    offset += 30 + n.length + comp.length;
  }
  const dir = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(Object.keys(archivos).length, 8);
  fin.writeUInt16LE(Object.keys(archivos).length, 10);
  fin.writeUInt32LE(dir.length, 12);
  fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...locales, dir, fin]);
}

const libro = (hoja: string, compartidos: string[]) =>
  zip({
    '[Content_Types].xml': '<Types/>',
    'xl/workbook.xml': '<workbook xmlns:r="r"><sheets><sheet name="Cartera" sheetId="1" r:id="rId7"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId7" Type="worksheet" Target="worksheets/hoja_a.xml"/></Relationships>',
    'xl/sharedStrings.xml': `<sst>${compartidos.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`,
    'xl/worksheets/hoja_a.xml': `<worksheet><sheetData>${hoja}</sheetData></worksheet>`,
  });

describe('CSV', () => {
  it('detecta punto y coma, respeta comillas y saltos dentro de celdas', () => {
    const t = leerCsv('Tipo;Ubicación;Descripción\r\nCasa;"Centro, La Plata";"Linda;\n""grande"""\r\n');
    expect(t).toEqual([
      ['Tipo', 'Ubicación', 'Descripción'],
      ['Casa', 'Centro, La Plata', 'Linda;\n"grande"'],
    ]);
  });

  it('detecta coma y tabulador', () => {
    expect(leerCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(leerCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('lee UTF-8 con BOM y Windows-1252 (como guarda Excel en Windows)', () => {
    const utf = leerPlanilla('a.csv', Buffer.from('﻿Tipo;Baños\nPH;2\n', 'utf8'));
    expect(utf[0]).toEqual(['Tipo', 'Baños']);
    const ansi = leerPlanilla('a.csv', Buffer.from([0x42, 0x61, 0xf1, 0x6f, 0x73, 0x0a, 0x31]));
    expect(ansi[0]).toEqual(['Baños']);
  });

  it('limpia espacios y descarta filas vacías', () => {
    expect(leerPlanilla('a.csv', Buffer.from('a;b\n x ; y \n;\n\n1;2\n;\n'))).toEqual([['a', 'b'], ['x', 'y'], ['1', '2']]);
  });

  it('rechaza archivos vacíos, .xls viejos y demasiadas filas', () => {
    expect(() => leerPlanilla('a.csv', Buffer.alloc(0))).toThrow(ErrorArchivo);
    expect(() => leerPlanilla('viejo.xls', Buffer.from('xx'))).toThrow(/97-2003/);
    const largo = `a\n${'1\n'.repeat(MAX_FILAS + 5)}`;
    expect(() => leerPlanilla('a.csv', Buffer.from(largo))).toThrow(/más de 2000/);
  });
});

describe('Excel (.xlsx)', () => {
  it('lee la primera hoja según el libro, con textos compartidos, en línea, números y celdas salteadas', () => {
    const hoja =
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Precio venta</t></is></c></row>' +
      '<row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" t="s"><v>3</v></c><c r="D3"><v>145000</v></c></row>';
    const t = leerPlanilla('cartera.xlsx', libro(hoja, ['Tipo', 'Ubicación', 'PH', 'Caballito &amp; alrededores']));
    expect(t).toEqual([
      ['Tipo', 'Ubicación', '', 'Precio venta'],
      ['PH', 'Caballito & alrededores', '', '145000'],
    ]);
  });

  it('reconoce el ZIP aunque el nombre no termine en .xlsx y rechaza uno dañado', () => {
    const b = libro('<row r="1"><c r="A1" t="inlineStr"><is><t>Tipo</t></is></c></row>', []);
    expect(leerPlanilla('sin-extension', b)).toEqual([['Tipo']]);
    expect(() => leerPlanilla('roto.xlsx', Buffer.from('PK\x03\x04basura'))).toThrow(ErrorArchivo);
    expect(() => leerPlanilla('texto.xlsx', Buffer.from('Tipo;Ubicación'))).toThrow(/Excel válido/);
  });
});

describe('números y monedas', () => {
  it.each([
    ['145.000', 145000],
    ['145000', 145000],
    ['1.250.000', 1250000],
    ['1.250,50', 1250.5],
    ['1,250.50', 1250.5],
    ['72,5', 72.5],
    ['72.5', 72.5],
    ['1,250,000', 1250000],
    ['USD 120.000', 120000],
    ['u$s 95000', 95000],
    ['$ 85.000', 85000],
    ['65 m²', 65],
  ])('"%s" → %d', (texto, esperado) => {
    expect(leerNumero(texto)).toBe(esperado);
  });

  it('vacío es null y lo que no es número es NaN', () => {
    expect(leerNumero('')).toBeNull();
    expect(leerNumero('  ')).toBeNull();
    expect(leerNumero('tres')).toBeNaN();
    expect(leerNumero('12a')).toBeNaN();
  });

  it('monedas con variantes y valor por defecto', () => {
    expect(leerMoneda('', 'USD')).toBe('USD');
    expect(leerMoneda('Dólares', 'ARS')).toBe('USD');
    expect(leerMoneda('u$s', 'ARS')).toBe('USD');
    expect(leerMoneda('pesos', 'USD')).toBe('ARS');
    expect(leerMoneda('euros', 'USD')).toBeNull();
  });
});

describe('encabezados', () => {
  it('normaliza acentos, mayúsculas, paréntesis y m²', () => {
    expect(normalizarEncabezado('Sup. Total (m²)')).toBe('sup_total');
    expect(normalizarEncabezado('Ubicación')).toBe('ubicacion');
    expect(normalizarEncabezado('Baños')).toBe('banos');
  });

  it('mapea títulos, claves y alias; informa desconocidas y obligatorias que faltan', () => {
    const m = mapearEncabezados(['Tipo de propiedad', 'Barrio', 'precio_venta', 'Superficie cubierta', 'Color favorito', '']);
    expect(m.indices).toMatchObject({ tipo: 0, ubicacion: 1, precio_venta: 2, sup_cubierta: 3 });
    expect(m.desconocidos).toEqual(['Color favorito']);
    expect(m.faltantes).toEqual([]);
    expect(mapearEncabezados(['Calle', 'Altura']).faltantes).toEqual(['Tipo', 'Ubicación']);
  });

  it('la plantilla se lee de vuelta con todas las columnas reconocidas', () => {
    const t = leerPlanilla('plantilla.csv', Buffer.from(plantillaCsv(), 'utf8'));
    const m = mapearEncabezados(t[0]!);
    expect(m.desconocidos).toEqual([]);
    expect(m.faltantes).toEqual([]);
    expect(t).toHaveLength(2);
  });
});
