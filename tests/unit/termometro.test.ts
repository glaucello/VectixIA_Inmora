// Fase 3, bloque 6: reglas del termómetro y comparación de precio por m².
import { describe, expect, it } from 'vitest';
import { comparar, cuantil, diagnosticar, explicacion, redondearPrecio, sugerencias, UMBRALES_POR_DEFECTO as U, type Actividad } from '@/dominio/termometro';

const act = (a: Partial<Actividad>): Actividad => ({ vistas: 0, consultas: 0, visitas: 0, diasPublicada: 60, ...a });
const venta = (precio: number, sup: number | null = 100) => ({ operacion: 'venta' as const, moneda: 'USD' as const, periodo: 'total' as const, precio, supCubierta: sup });

describe('diagnóstico', () => {
  it('muchas vistas y ninguna consulta, o pocas: la miran y no consultan', () => {
    expect(diagnosticar(act({ vistas: 80 }), U)).toBe('miran_no_consultan');
    expect(diagnosticar(act({ vistas: 400, consultas: 4 }), U)).toBe('miran_no_consultan');
    // Aunque esté recién publicada: la señal es clara.
    expect(diagnosticar(act({ vistas: 120, diasPublicada: 3 }), U)).toBe('miran_no_consultan');
  });

  it('con consultas suficientes tiene movimiento', () => {
    expect(diagnosticar(act({ vistas: 400, consultas: 6 }), U)).toBe('con_movimiento');
    expect(diagnosticar(act({ vistas: 79 }), U)).not.toBe('miran_no_consultan');
    expect(diagnosticar(act({ vistas: 10, visitas: 1 }), U)).toBe('con_movimiento');
  });

  it('sin consultas ni visitas: recién publicada hasta cumplir la ventana, después sin movimiento', () => {
    expect(diagnosticar(act({ vistas: 20, diasPublicada: 29 }), U)).toBe('nueva');
    expect(diagnosticar(act({ vistas: 20, diasPublicada: 30 }), U)).toBe('sin_movimiento');
    expect(diagnosticar(act({ diasPublicada: 90 }), { dias: 60, vistasPorConsulta: 80 })).toBe('sin_movimiento');
  });

  it('explica con números y en singular cuando corresponde', () => {
    expect(explicacion('miran_no_consultan', act({ vistas: 120, consultas: 1 }), U)).toBe('En los últimos 30 días tuvo 120 vistas y 1 consulta: la miran, pero no se animan a consultar.');
    expect(explicacion('nueva', act({ diasPublicada: 1 }), U)).toBe('Lleva 1 día publicada y todavía no tiene consultas.');
  });
});

describe('precio por m² frente a las parecidas', () => {
  it('cuantiles con interpolación', () => {
    expect(cuantil([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(cuantil([10, 20, 30, 40, 50], 0.25)).toBe(20);
    expect(cuantil([7], 0.75)).toBe(7);
  });

  it('compara contra la mediana y sugiere el precio en la mediana, redondeado', () => {
    const c = comparar(venta(250_000), [1800, 2000, 2100, 2200, 2400])!;
    expect(c.precioM2).toBe(2500);
    expect(c.mediana).toBe(2100);
    expect(c.diferenciaPct).toBe(19);
    expect(c.lectura).toBe('arriba');
    expect(c.sugerido).toBe(210_000);
    expect([c.bajo, c.alto]).toEqual([2000, 2200]);
    expect(comparar(venta(200_000), [1800, 2000, 2100, 2200, 2400])!.lectura).toBe('en_linea');
    expect(comparar(venta(150_000), [1800, 2000, 2100, 2200, 2400])!.lectura).toBe('abajo');
  });

  it('sin superficie o con menos de 3 parecidas no compara', () => {
    expect(comparar(venta(250_000, null), [1, 2, 3])).toBeNull();
    expect(comparar(venta(250_000), [2000, 2100])).toBeNull();
    expect(comparar(venta(250_000), [2000, 0, Number.NaN, 2100])).toBeNull();
  });

  it('redondea como en una vidriera', () => {
    expect(redondearPrecio(213_456, 'USD', 'total')).toBe(213_000);
    expect(redondearPrecio(98_765_432, 'ARS', 'total')).toBe(98_800_000);
    expect(redondearPrecio(456_789, 'ARS', 'mensual')).toBe(457_000);
    expect(redondearPrecio(3, 'USD', 'mensual')).toBe(10);
  });
});

describe('qué hacer', () => {
  const arriba = comparar(venta(250_000), [1800, 2000, 2100, 2200, 2400])!;
  const enLinea = comparar(venta(205_000), [1800, 2000, 2100, 2200, 2400])!;

  it('si está cara, propone acercarla a la mediana', () => {
    const s = sugerencias('miran_no_consultan', [arriba], null);
    expect(s).toEqual(['Está 19 % arriba de la mediana de 5 parecidas. Hablá con el propietario de acercarla a USD 210.000.']);
  });

  it('si el precio está bien, apunta a fotos y título; sin movimiento, a difundirla', () => {
    expect(sugerencias('miran_no_consultan', [enLinea], null)[0]).toMatch(/portada, las fotos y el título/);
    expect(sugerencias('sin_movimiento', [enLinea], null).join(' ')).toMatch(/Interesados que coinciden/);
    expect(sugerencias('sin_movimiento', [], null)[0]).toBe('Revisá el precio con el propietario.');
  });

  it('con un cambio de precio reciente no sugiere otro', () => {
    const s = sugerencias('miran_no_consultan', [arriba], 5);
    expect(s[0]).toBe('El precio cambió hace 5 días: esperá a ver cómo responde antes de tocarlo otra vez.');
    expect(s.join(' ')).not.toMatch(/acercarla/);
  });

  it('con movimiento solo avisa si está cara; si no, nada', () => {
    expect(sugerencias('con_movimiento', [arriba], null)[0]).toMatch(/^Por ahora tiene movimiento/);
    expect(sugerencias('con_movimiento', [enLinea], null)).toEqual([]);
    expect(sugerencias(null, [enLinea], null)).toEqual([]);
  });
});
