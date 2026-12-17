import { describe, expect, it } from 'vitest';
import { convertir, distanciaKm, entra, evaluar, type BusquedaMatch, type PropiedadMatch } from '@/dominio/matching';

const zonas = {
  palermo: { id: 10, padreId: 1, nombre: 'Palermo' },
  belgrano: { id: 11, padreId: 1, nombre: 'Belgrano' },
  caba: { id: 1, padreId: null, nombre: 'CABA' },
  gonnet: { id: 20, padreId: 2, nombre: 'Gonnet' },
  laPlata: { id: 2, padreId: null, nombre: 'La Plata' },
};

const prop = (x: Partial<PropiedadMatch> = {}): PropiedadMatch => ({
  tipoId: 1,
  tipo: 'Departamento',
  ubicaciones: [zonas.palermo, zonas.caba],
  operaciones: [{ operacion: 'venta', precio: 100000, moneda: 'USD', periodo: 'total' }],
  ambientes: 3,
  dormitorios: 2,
  banos: 1,
  cocheras: 0,
  supTotal: 70,
  supCubierta: 65,
  expensas: 80000,
  monedaExpensas: 'ARS',
  amenities: ['balcon', 'apto_credito'],
  ...x,
});

const busca = (x: Partial<BusquedaMatch> = {}): BusquedaMatch => ({
  operacion: 'venta',
  moneda: 'USD',
  precioMinimo: null,
  precioMaximo: 100000,
  tipos: [1],
  zonas: [zonas.palermo],
  ambientesMin: 3,
  dormitoriosMin: null,
  banosMin: null,
  cocherasMin: null,
  supMin: null,
  expensasMax: null,
  amenities: [],
  ...x,
});

describe('matching', () => {
  it('excluye por operación, tipo, zona lejana y precio más de un 10 % arriba', () => {
    expect(evaluar(prop({ operaciones: [{ operacion: 'alquiler', precio: 500000, moneda: 'ARS', periodo: 'mensual' }] }), busca(), null).excluida).toBe('operacion');
    expect(evaluar(prop({ tipoId: 2 }), busca(), null).excluida).toBe('tipo');
    expect(evaluar(prop({ ubicaciones: [zonas.gonnet, zonas.laPlata] }), busca(), null).excluida).toBe('zona');
    expect(evaluar(prop({ operaciones: [{ operacion: 'venta', precio: 111000, moneda: 'USD', periodo: 'total' }] }), busca(), null).excluida).toBe('precio');
    // Sin tipos ni zonas elegidas no se excluye por eso.
    expect(evaluar(prop({ tipoId: 9, ubicaciones: [zonas.gonnet] }), busca({ tipos: [], zonas: [] }), null).excluida).toBeNull();
  });

  it('todo lo pedido cumplido da 100 y se explica criterio por criterio', () => {
    const e = evaluar(prop(), busca(), null);
    expect(e.puntaje).toBe(100);
    expect(entra(e)).toBe(true);
    expect(e.detalle.map((c) => [c.clave, c.resultado])).toEqual([
      ['operacion', 'cumple'],
      ['tipo', 'cumple'],
      ['zona', 'cumple'],
      ['precio', 'cumple'],
      ['ambientes', 'cumple'],
    ]);
    expect(e.detalle.find((c) => c.clave === 'precio')!.texto).toBe('USD 100.000, dentro de lo buscado');
  });

  it('la zona vecina, el precio apenas arriba y un ambiente menos suman la mitad', () => {
    const e = evaluar(prop({ ubicaciones: [zonas.belgrano, zonas.caba], ambientes: 2, operaciones: [{ operacion: 'venta', precio: 105000, moneda: 'USD', periodo: 'total' }] }), busca(), null);
    expect(e.detalle.find((c) => c.clave === 'zona')).toMatchObject({ resultado: 'parcial', texto: 'Belgrano, cerca de Palermo' });
    expect(e.detalle.find((c) => c.clave === 'precio')).toMatchObject({ resultado: 'parcial', texto: 'USD 105.000, 5 % arriba del máximo' });
    expect(e.detalle.find((c) => c.clave === 'ambientes')).toMatchObject({ resultado: 'parcial', texto: '2 ambientes, pide 3' });
    expect(e.puntaje).toBe(50);
    expect(entra(e)).toBe(false);
  });

  it('un dato que falta no descarta: cuenta como parcial', () => {
    const e = evaluar(prop({ ambientes: null, operaciones: [{ operacion: 'venta', precio: null, moneda: 'USD', periodo: 'total' }] }), busca(), null);
    expect(e.detalle.find((c) => c.clave === 'precio')!.texto).toBe('Precio a consultar');
    expect(e.detalle.find((c) => c.clave === 'ambientes')!.texto).toBe('Sin dato (pide 3 o más)');
    // zona 25 + precio 15 + ambientes 7,5 sobre 70
    expect(e.puntaje).toBe(68);
  });

  it('pasa otra moneda con el dólar MEP; sin cotización queda parcial', () => {
    const enPesos = prop({ operaciones: [{ operacion: 'venta', precio: 120_000_000, moneda: 'ARS', periodo: 'total' }] });
    const con = evaluar(enPesos, busca(), 1250);
    expect(con.detalle.find((c) => c.clave === 'precio')).toMatchObject({ resultado: 'cumple', texto: '$ 120.000.000 (≈ USD 96.000 al MEP), dentro de lo buscado' });
    expect(evaluar(enPesos, busca(), null).detalle.find((c) => c.clave === 'precio')!.resultado).toBe('parcial');
    expect(convertir(100, 'USD', 'ARS', 1000)).toBe(100000);
    expect(convertir(100, 'USD', 'USD', null)).toBe(100);
  });

  it('cocheras, superficie, expensas y lo imprescindible', () => {
    const e = evaluar(
      prop(),
      busca({
        cocherasMin: 1,
        supMin: 70,
        expensasMax: 70000,
        moneda: 'ARS',
        precioMaximo: null,
        amenities: [
          { clave: 'balcon', nombre: 'Balcón' },
          { clave: 'acepta_mascotas', nombre: 'Acepta mascotas' },
        ],
      }),
      null,
    );
    const r = Object.fromEntries(e.detalle.map((c) => [c.clave, [c.resultado, c.texto]]));
    expect(r.cocheras).toEqual(['no', 'Sin cochera']);
    expect(r.superficie).toEqual(['parcial', '65 m², pide 70 m²']);
    expect(r.expensas).toEqual(['parcial', '$ 80.000, más de lo que quiere pagar']);
    expect(r.amenities).toEqual(['parcial', 'Le falta: acepta mascotas']);
  });
  it('dos barrios de comunas distintas son vecinos si sus centros están a 4 km o menos', () => {
    const palermo = { id: 30, padreId: 3, nombre: 'Palermo', lat: -34.5781, lon: -58.4265 };
    const belgrano = { id: 31, padreId: 4, nombre: 'Belgrano', lat: -34.5627, lon: -58.4583 };
    const mataderos = { id: 32, padreId: 5, nombre: 'Mataderos', lat: -34.6581, lon: -58.5034 };
    expect(distanciaKm(palermo, belgrano)).toBeLessThan(4);
    const b = busca({ zonas: [palermo] });
    expect(evaluar(prop({ ubicaciones: [belgrano] }), b, null).detalle.find((c) => c.clave === 'zona')).toMatchObject({ resultado: 'parcial', texto: 'Belgrano, cerca de Palermo' });
    expect(evaluar(prop({ ubicaciones: [mataderos] }), b, null).excluida).toBe('zona');
  });
});
