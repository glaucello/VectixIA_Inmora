import { describe, expect, it } from 'vitest';
import { ceros, completarSerie, rangoDia, sumar, sumarDias, tasaConsulta, ultimosDias, variacion } from '@/dominio/estadisticas';

describe('estadísticas: días de Argentina', () => {
  it('un día va de 03:00 UTC a 03:00 UTC del siguiente', () => {
    const { desde, hasta } = rangoDia('2026-12-17');
    expect(desde.toISOString()).toBe('2026-12-17T03:00:00.000Z');
    expect(hasta.toISOString()).toBe('2026-12-18T03:00:00.000Z');
  });

  it('suma días cruzando meses y años', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(ultimosDias('2026-12-02', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('completa los días sin movimiento con ceros', () => {
    const s = completarSerie([{ fecha: '2026-12-01', ...ceros(), vistas: 4 }], ultimosDias('2026-12-02', 3));
    expect(s.map((d) => d.vistas)).toEqual([0, 4, 0]);
    expect(sumar(s).vistas).toBe(4);
  });
});

describe('estadísticas: comparaciones', () => {
  it('variación contra el período anterior, sin base no hay porcentaje', () => {
    expect(variacion(15, 10)).toBe(50);
    expect(variacion(5, 10)).toBe(-50);
    expect(variacion(3, 0)).toBeNull();
  });

  it('consultas cada 100 vistas, con un decimal', () => {
    expect(tasaConsulta(1, 3)).toBe(33.3);
    expect(tasaConsulta(0, 0)).toBeNull();
  });
});
