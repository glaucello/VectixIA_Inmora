import { describe, expect, it } from 'vitest';
import { calcularAcm, convertir, percentil, redondearValor, supReferencia } from '@/dominio/tasaciones';

const c = (id: number, precio: number, supCubierta: number | null, extra: { moneda?: 'USD' | 'ARS'; ajustePct?: number | null } = {}) => ({
  id,
  precio,
  supCubierta,
  moneda: extra.moneda ?? ('USD' as const),
  ajustePct: extra.ajustePct ?? null,
});
const base = { moneda: 'USD' as const, tipoCambio: null, supReferencia: 70, operacion: 'venta' as const };

describe('superficie de referencia', () => {
  it('cubierta más la mitad de la semicubierta; si no hay, la total', () => {
    expect(supReferencia({ supCubierta: 70, supSemicubierta: 10, supTotal: 85 })).toBe(75);
    expect(supReferencia({ supCubierta: null, supSemicubierta: null, supTotal: 85 })).toBe(85);
    expect(supReferencia({ supCubierta: null, supSemicubierta: 5, supTotal: null })).toBeNull();
  });
});

describe('percentiles y redondeo', () => {
  it('interpola entre valores', () => {
    expect(percentil([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentil([10, 20, 30], 0.25)).toBe(15);
    expect(percentil([7], 0.75)).toBe(7);
  });
  it('redondea según moneda y operación', () => {
    expect(redondearValor(161_499, 'USD', 'venta')).toBe(161_000);
    expect(redondearValor(161_500, 'USD', 'venta')).toBe(162_000);
    expect(redondearValor(853, 'USD', 'alquiler')).toBe(850);
    expect(redondearValor(152_340_000, 'ARS', 'venta')).toBe(152_300_000);
    expect(redondearValor(612_400, 'ARS', 'alquiler')).toBe(612_000);
  });
  it('convierte con el dólar y avisa si falta', () => {
    expect(convertir(100, 'USD', 'ARS', 1200)).toBe(120_000);
    expect(convertir(120_000, 'ARS', 'USD', 1200)).toBe(100);
    expect(convertir(100, 'USD', 'USD', null)).toBe(100);
    expect(convertir(100, 'ARS', 'USD', null)).toBeNull();
  });
});

describe('ACM', () => {
  it('usa la mediana para el sugerido y los cuartiles para el rango', () => {
    // USD/m²: 2000, 2200, 2400, 2600 → p25 2150, mediana 2300, p75 2450.
    const r = calcularAcm([c(1, 140_000, 70), c(2, 154_000, 70), c(3, 168_000, 70), c(4, 182_000, 70)], base);
    expect(r.usados).toBe(4);
    expect(r.porM2).toMatchObject({ minimo: 2000, p25: 2150, mediana: 2300, p75: 2450, maximo: 2600 });
    expect(r.propuesta).toEqual({ minimo: 151_000, sugerido: 161_000, maximo: 172_000 });
    expect(r.avisos).toEqual([]);
  });

  it('aplica el ajuste de cada comparable', () => {
    const r = calcularAcm([c(1, 200_000, 100, { ajustePct: -10 })], base);
    expect(r.filas[0]).toMatchObject({ porM2: 2000, ajustado: 1800 });
    expect(r.avisos[0]).toMatch(/menos de 3/);
  });

  it('convierte pesos con el dólar y excluye lo que no se puede usar', () => {
    const r = calcularAcm([c(1, 240_000_000, 100, { moneda: 'ARS' }), c(2, 150_000, null), c(3, 160_000, 80)], { ...base, tipoCambio: 1200 });
    expect(r.filas[0]).toMatchObject({ precio: 200_000, porM2: 2000 });
    expect(r.filas[1]!.excluido).toBe('Sin superficie cubierta');
    expect(r.usados).toBe(2);
    const sinDolar = calcularAcm([c(1, 240_000_000, 100, { moneda: 'ARS' })], base);
    expect(sinDolar.filas[0]!.excluido).toMatch(/dólar/);
    expect(sinDolar.propuesta).toBeNull();
  });

  it('sin superficie de referencia no propone valores pero sí calcula el m²', () => {
    const r = calcularAcm([c(1, 140_000, 70), c(2, 154_000, 70), c(3, 168_000, 70)], { ...base, supReferencia: null });
    expect(r.porM2?.mediana).toBe(2200);
    expect(r.propuesta).toBeNull();
    expect(r.avisos.join(' ')).toMatch(/superficie de referencia/);
  });
});
