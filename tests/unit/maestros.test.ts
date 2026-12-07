// Reglas puras de maestros y del dólar MEP.
import { describe, expect, it } from 'vitest';
import { enArgentina, leerArgentinaDatos, leerCriptoYa, leerDolarApi, tocaActualizar } from '@/dominio/cotizaciones';
import { HIJOS_PERMITIDOS, rutaHija, slug } from '@/dominio/maestros';
import { slug as slugCarga } from '../../scripts/geografia-lib.mjs';

describe('slug', () => {
  it('es igual al de la carga de Georef (las direcciones del portal no cambian)', () => {
    for (const t of ['Villa Gral. Belgrano', 'Ñuñoa', 'San José de la Esquina', '  Palermo   Chico ', 'Coronel Dorrego (C.D.)', '¿?', 'Tres Arroyos 2']) {
      expect(slug(t)).toBe(slugCarga(t));
    }
    expect(slug('Villa Gral. Belgrano')).toBe('villa-gral-belgrano');
    expect(slug('Ñuñoa')).toBe('nunoa');
    expect(slug('¿?')).toBe('sin-nombre');
  });
});

describe('ubicaciones', () => {
  it('ruta de una ubicación nueva: en CABA no se nombra la comuna', () => {
    expect(rutaHija('Palermo Soho', { tipo: 'partido', ruta: 'Comuna 14, CABA' })).toBe('Palermo Soho, CABA');
    expect(rutaHija('Palermo Soho', { tipo: 'barrio', ruta: 'Palermo, CABA' })).toBe('Palermo Soho, Palermo, CABA');
    expect(rutaHija('Manzanares', { tipo: 'partido', ruta: 'Pilar, Buenos Aires' })).toBe('Manzanares, Pilar, Buenos Aires');
  });

  it('a mano solo se agregan localidades, barrios y sub-barrios', () => {
    expect(HIJOS_PERMITIDOS.provincia).toEqual([]);
    expect(HIJOS_PERMITIDOS.partido).toEqual(['localidad', 'barrio']);
    expect(HIJOS_PERMITIDOS.sub_barrio).toEqual([]);
  });
});

describe('dólar MEP: fuentes', () => {
  it('DolarAPI: toma la venta y la fecha en hora argentina', () => {
    expect(leerDolarApi({ moneda: 'USD', casa: 'bolsa', compra: 1638.9, venta: 1664.8, fechaActualizacion: '2026-12-07T14:32:00.000Z' })).toEqual({ tasa: 1664.8, fecha: '2026-12-07', fuente: 'dolarapi' });
    // 01:00 UTC del 8 es todavía el 7 en Argentina.
    expect(leerDolarApi({ venta: 1000, fechaActualizacion: '2026-12-08T01:00:00Z' }).fecha).toBe('2026-12-07');
  });

  it('ArgentinaDatos: histórico ordenado por fecha', () => {
    const r = leerArgentinaDatos([
      { casa: 'bolsa', compra: 1641.9, venta: 1659.4, fecha: '2026-12-05' },
      { casa: 'bolsa', compra: 36.97, venta: 36.97, fecha: '2018-10-29' },
    ]);
    expect(r.map((x) => [x.fecha, x.tasa])).toEqual([
      ['2018-10-29', 36.97],
      ['2026-12-05', 1659.4],
    ]);
  });

  it('CriptoYa: mep.al30 a 24 horas', () => {
    const ts = Date.parse('2026-12-07T21:00:00Z') / 1000;
    expect(leerCriptoYa({ mep: { al30: { '24hs': { price: 1660.89, timestamp: ts }, ci: { price: 1, timestamp: ts } } } })).toEqual({ tasa: 1660.89, fecha: '2026-12-07', fuente: 'criptoya' });
  });

  it('rechaza respuestas raras en vez de guardar un valor dudoso', () => {
    expect(() => leerDolarApi({ venta: 0, fechaActualizacion: '2026-12-07T14:32:00Z' })).toThrow(/inválida/);
    expect(() => leerDolarApi({ venta: 'mil', fechaActualizacion: '2026-12-07T14:32:00Z' })).toThrow(/inválida/);
    expect(() => leerDolarApi({ venta: 1000, fechaActualizacion: 'ayer' })).toThrow(/fecha/);
    expect(() => leerDolarApi([])).toThrow(/inesperada/);
    expect(() => leerArgentinaDatos([])).toThrow(/inesperada/);
    expect(() => leerArgentinaDatos([{ venta: 10, fecha: '07/12/2026' }])).toThrow(/fecha/);
    expect(() => leerCriptoYa({ mep: {} })).toThrow(/inesperada/);
    expect(() => leerCriptoYa('<html>')).toThrow(/inesperada/);
  });
});

describe('dólar MEP: cuándo actualizar', () => {
  it('días hábiles desde las 18:30 de Argentina (UTC-3)', () => {
    expect(tocaActualizar(new Date('2026-12-07T21:29:00Z'))).toBe(false); // lunes 18:29
    expect(tocaActualizar(new Date('2026-12-07T21:30:00Z'))).toBe(true); // lunes 18:30
    expect(tocaActualizar(new Date('2026-12-08T02:00:00Z'))).toBe(true); // lunes 23:00
    expect(tocaActualizar(new Date('2026-12-12T22:00:00Z'))).toBe(false); // sábado 19:00
    expect(tocaActualizar(new Date('2026-12-14T03:30:00Z'))).toBe(false); // lunes 00:30 (todavía no cerró)
  });

  it('fecha argentina', () => {
    expect(enArgentina(new Date('2026-12-08T02:59:00Z'))).toMatchObject({ fecha: '2026-12-07', hora: 23, minuto: 59, habil: true });
    expect(enArgentina(new Date('2026-12-13T12:00:00Z')).habil).toBe(false);
  });
});
