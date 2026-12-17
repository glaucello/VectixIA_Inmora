import { describe, expect, it } from 'vitest';
import { criteriosAlerta, criteriosSinResultado, describirBusqueda, limitesRevision, precioM2, tieneCriterios, tocaRevisar } from '@/dominio/cuenta-buscador';
import type { TarjetaPortal } from '@/dominio/portal-busqueda';

describe('describirBusqueda', () => {
  it('arma la búsqueda en palabras', () => {
    expect(
      describirBusqueda(
        { operacion: 'venta', tipo: 'departamento', ubicacion: 5, precioMax: 150000, ambientes: 3, amenities: ['balcon'] },
        { tipo: 'Departamento', lugar: 'Palermo, CABA', amenities: { balcon: 'Balcón' } },
      ),
    ).toBe('Departamento en venta en Palermo, CABA, hasta USD 150.000, 3 ambientes o más, con balcón');
    expect(describirBusqueda({ operacion: 'alquiler', precioMin: 300000, precioMax: 500000, dormitorios: 1 })).toBe('Propiedades en alquiler, entre $ 300.000 y $ 500.000, 1 dormitorio o más');
    expect(describirBusqueda({})).toBe('Propiedades en venta o alquiler');
  });
});

describe('criterios', () => {
  it('la alerta no guarda página ni orden; la búsqueda sin resultado tampoco la zona del mapa', () => {
    const f = { operacion: 'venta' as const, pagina: 3, orden: 'precio_asc' as const, zona: { sur: -35, oeste: -59, norte: -34, este: -58 } };
    expect(criteriosAlerta(f)).toEqual({ operacion: 'venta', zona: f.zona });
    expect(criteriosSinResultado(f)).toEqual({ operacion: 'venta' });
    expect(tieneCriterios({ pagina: 2, orden: 'recientes' })).toBe(false);
  });
});

describe('cuándo se revisa una alerta', () => {
  // 17/12/2026 en Argentina (UTC-3).
  const a = (horaAr: number) => limitesRevision(new Date(`2026-12-17T${String(horaAr).padStart(2, '0')}:30:00-03:00`), '2026-12-17', horaAr);
  const hace = (dias: number, hora = 10) => new Date(Date.parse(`2026-12-17T${String(hora).padStart(2, '0')}:00:00-03:00`) - dias * 86_400_000);

  it('al instante: en cada pasada, salvo que se haya revisado hace menos de un minuto', () => {
    expect(tocaRevisar('inmediata', null, a(3))).toBe(true);
    expect(tocaRevisar('inmediata', new Date('2026-12-17T03:30:00-03:00'), a(3))).toBe(false);
    expect(tocaRevisar('inmediata', new Date('2026-12-17T03:28:00-03:00'), a(3))).toBe(true);
  });

  it('diaria: desde las 9 de Argentina, una vez por día', () => {
    expect(tocaRevisar('diaria', hace(1), a(8))).toBe(false);
    expect(tocaRevisar('diaria', hace(1), a(9))).toBe(true);
    expect(tocaRevisar('diaria', hace(0, 9), a(15))).toBe(false);
    // Revisada ayer a las 23:59 de Argentina (ya es 18/12 en UTC): igual toca hoy.
    expect(tocaRevisar('diaria', new Date('2026-12-16T23:59:00-03:00'), a(9))).toBe(true);
  });

  it('semanal: desde las 9, si pasaron 7 días o más', () => {
    expect(tocaRevisar('semanal', hace(6), a(10))).toBe(false);
    expect(tocaRevisar('semanal', hace(7), a(10))).toBe(true);
    expect(tocaRevisar('semanal', hace(7), a(8))).toBe(false);
  });
});

describe('precioM2', () => {
  const t = (x: Partial<TarjetaPortal>): TarjetaPortal =>
    ({ operaciones: [{ operacion: 'venta', precio: 120000, moneda: 'USD', periodo: 'total', precioVisible: true }], supCubierta: 60, supTotal: 70, ...x }) as TarjetaPortal;
  it('usa la superficie cubierta y la primera operación', () => {
    expect(precioM2(t({}))).toEqual({ valor: 2000, moneda: 'USD' });
    expect(precioM2(t({ supCubierta: null }))).toEqual({ valor: 1714, moneda: 'USD' });
  });
  it('no lo calcula sin precio visible, sin superficie ni para alquileres', () => {
    expect(precioM2(t({ operaciones: [{ operacion: 'venta', precio: null, moneda: 'USD', periodo: 'total', precioVisible: false }] }))).toBeNull();
    expect(precioM2(t({ supCubierta: null, supTotal: null }))).toBeNull();
    expect(precioM2(t({ operaciones: [{ operacion: 'alquiler', precio: 500000, moneda: 'ARS', periodo: 'mensual', precioVisible: true }] }))).toBeNull();
  });
});
