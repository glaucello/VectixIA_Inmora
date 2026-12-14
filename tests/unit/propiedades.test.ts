// Reglas puras del inventario.
import { describe, expect, it } from 'vitest';
import { codigoPara, coordenadasTexto, direccionTexto, distanciaMetros, enArgentina, ESTADOS_PROPIEDAD, leerCoordenadas, pidePublicar, precioTexto, puntoPublico, TRANSICIONES, tituloPorDefecto } from '@/dominio/propiedades';

describe('textos', () => {
  it('precio: moneda, miles con punto, período y "Consultar"', () => {
    expect(precioTexto({ precio: 145000, moneda: 'USD', periodo: 'total', precioVisible: true })).toBe('USD 145.000');
    expect(precioTexto({ precio: 650000, moneda: 'ARS', periodo: 'mensual', precioVisible: true })).toBe('$ 650.000 /mes');
    expect(precioTexto({ precio: 85.5, moneda: 'USD', periodo: 'diario', precioVisible: true })).toBe('USD 85,5 /día');
    expect(precioTexto({ precio: null, moneda: 'USD', periodo: 'total', precioVisible: true })).toBe('Consultar');
    expect(precioTexto({ precio: 100, moneda: 'USD', periodo: 'total', precioVisible: false })).toBe('Consultar');
  });

  it('título por defecto, dirección y código', () => {
    expect(tituloPorDefecto({ tipo: 'Departamento', ambientes: 3, ubicacion: 'Palermo, CABA' })).toBe('Departamento 3 ambientes en Palermo');
    expect(tituloPorDefecto({ tipo: 'Casa', ambientes: 1, ubicacion: 'Funes, Rosario, Santa Fe' })).toBe('Casa 1 ambiente en Funes');
    expect(tituloPorDefecto({ tipo: 'Terreno / Lote', ambientes: null, ubicacion: 'Pilar, Buenos Aires' })).toBe('Terreno / Lote en Pilar');
    expect(direccionTexto({ calle: 'Gorriti', altura: '4500', piso: '3', depto: 'B' })).toBe('Gorriti 4500, piso 3 B');
    expect(direccionTexto({ calle: 'Ruta 8', altura: null, piso: null, depto: null })).toBe('Ruta 8');
    expect(direccionTexto({ calle: null, altura: '10', piso: null, depto: null })).toBeNull();
    expect([codigoPara(7), codigoPara(12345)]).toEqual(['P-0007', 'P-12345']);
  });
});

describe('ciclo de estados', () => {
  it('todos los estados tienen salida y las transiciones apuntan a estados válidos', () => {
    for (const e of ESTADOS_PROPIEDAD) {
      expect(TRANSICIONES[e].length).toBeGreaterThan(0);
      for (const h of TRANSICIONES[e]) expect(ESTADOS_PROPIEDAD).toContain(h);
      expect(TRANSICIONES[e]).not.toContain(e);
    }
    expect(TRANSICIONES.baja).toEqual(['borrador']);
  });

  it('publicar = pasar a activa desde un estado no visible', () => {
    expect(pidePublicar('borrador', 'activa')).toBe(true);
    expect(pidePublicar('pausada', 'activa')).toBe(true);
    expect(pidePublicar('reservada', 'activa')).toBe(false);
    expect(pidePublicar('activa', 'reservada')).toBe(false);
  });
});

describe('coordenadas pegadas', () => {
  const pin = { lat: -34.5889, lon: -58.4305 };
  it('lee lo que copia Google Maps y los enlaces largos', () => {
    for (const t of ['-34.5889, -58.4305', ' -34.5889,-58.4305 ', '(-34.5889, -58.4305)', '−34.5889; −58.4305', coordenadasTexto(pin)]) expect(leerCoordenadas(t)).toEqual(pin);
    expect(leerCoordenadas('https://www.google.com/maps/place/Algo/@-34.6,-58.5,17z/data=!3m1!8m2!3d-34.5889!4d-58.4305')).toEqual(pin);
    expect(leerCoordenadas('https://www.google.com/maps/@-34.5889,-58.4305,17z')).toEqual(pin);
    expect(leerCoordenadas('https://www.google.com/maps/search/?api=1&query=-34.5889%2C-58.4305')).toEqual(pin);
  });

  it('rechaza lo que no entiende y distingue lo que queda afuera del país', () => {
    for (const t of ['', 'Gorriti 4500', '-34.5889', '1234.5, -58', '-95, -58', 'https://maps.app.goo.gl/abc']) expect(leerCoordenadas(t)).toBeNull();
    expect(enArgentina(pin)).toBe(true);
    expect(enArgentina({ lat: pin.lon, lon: pin.lat })).toBe(false); // invertidas
    expect(enArgentina({ lat: 40.4, lon: -3.7 })).toBe(false);
  });
});

describe('punto público', () => {
  const zona = { lat: -34.58, lon: -58.42 };
  it('aproximado: entre 150 y 300 m, siempre el mismo para la misma propiedad y distinto entre propiedades', () => {
    const a = puntoPublico(42, -34.5889, -58.4305, 'aproximada', zona);
    expect(puntoPublico(42, -34.5889, -58.4305, 'aproximada', zona)).toEqual(a);
    const d = distanciaMetros(a, { lat: -34.5889, lon: -58.4305 });
    expect(d).toBeGreaterThanOrEqual(149);
    expect(d).toBeLessThanOrEqual(301);
    expect(puntoPublico(43, -34.5889, -58.4305, 'aproximada', zona)).not.toEqual(a);
    for (let id = 1; id < 300; id++) {
      const m = distanciaMetros(puntoPublico(id, -34.6, -58.4, 'aproximada', zona), { lat: -34.6, lon: -58.4 });
      expect(m).toBeGreaterThanOrEqual(149);
      expect(m).toBeLessThanOrEqual(301);
    }
  });

  it('exacta: el mismo punto; oculta: el centro de la zona', () => {
    expect(puntoPublico(1, -34.5, -58.4, 'exacta', zona)).toEqual({ lat: -34.5, lon: -58.4 });
    expect(puntoPublico(1, -34.5, -58.4, 'oculta', zona)).toEqual(zona);
  });
});
