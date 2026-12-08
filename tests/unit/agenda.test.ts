import { describe, expect, it } from 'vitest';
import { cuandoLargo, faltaDevolucion, fechaAr, horaAr, instanteAr, lunesDe, seSuperponen, sumarDias, textoWhatsappSeleccion } from '@/dominio/agenda';

const f = (iso: string) => new Date(iso);

describe('hora argentina', () => {
  it('convierte ida y vuelta con UTC-3', () => {
    const i = instanteAr('2026-12-08', '14:30');
    expect(i.toISOString()).toBe('2026-12-08T17:30:00.000Z');
    expect(fechaAr(i)).toBe('2026-12-08');
    expect(horaAr(i)).toBe('14:30');
  });
  it('a la madrugada UTC todavía es el día anterior en la Argentina', () => {
    expect(fechaAr(f('2026-12-09T02:00:00Z'))).toBe('2026-12-08');
  });
  it('suma días y cruza de mes y de año', () => {
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('lunesDe devuelve el lunes de la semana', () => {
    expect(lunesDe('2026-12-08')).toBe('2026-12-07'); // martes
    expect(lunesDe('2026-12-07')).toBe('2026-12-07'); // lunes
    expect(lunesDe('2026-12-13')).toBe('2026-12-07'); // domingo
  });
  it('cuandoLargo describe día y hora', () => {
    expect(cuandoLargo(instanteAr('2026-12-08', '09:05'))).toMatch(/martes 8 de diciembre.*09:05/i);
  });
});

describe('superposición de visitas', () => {
  const a = { inicio: f('2026-12-08T13:00:00Z'), fin: f('2026-12-08T13:45:00Z') };
  it('se pisan si comparten un tramo', () => {
    expect(seSuperponen(a, { inicio: f('2026-12-08T13:30:00Z'), fin: f('2026-12-08T14:00:00Z') })).toBe(true);
    expect(seSuperponen(a, { inicio: f('2026-12-08T12:00:00Z'), fin: f('2026-12-08T15:00:00Z') })).toBe(true);
  });
  it('una que empieza justo cuando termina la otra no se pisa', () => {
    expect(seSuperponen(a, { inicio: f('2026-12-08T13:45:00Z'), fin: f('2026-12-08T14:30:00Z') })).toBe(false);
    expect(seSuperponen(a, { inicio: f('2026-12-08T12:15:00Z'), fin: f('2026-12-08T13:00:00Z') })).toBe(false);
  });
});

describe('devolución pendiente', () => {
  const ahora = f('2026-12-08T18:00:00Z');
  it('falta cuando la visita activa ya terminó', () => {
    expect(faltaDevolucion({ estado: 'confirmada', fin: '2026-12-08T17:00:00Z' }, ahora)).toBe(true);
    expect(faltaDevolucion({ estado: 'solicitada', fin: '2026-12-08T17:00:00Z' }, ahora)).toBe(true);
  });
  it('no falta si todavía no terminó o ya está cerrada', () => {
    expect(faltaDevolucion({ estado: 'confirmada', fin: '2026-12-08T19:00:00Z' }, ahora)).toBe(false);
    expect(faltaDevolucion({ estado: 'realizada', fin: '2026-12-08T17:00:00Z' }, ahora)).toBe(false);
    expect(faltaDevolucion({ estado: 'cancelada', fin: '2026-12-08T17:00:00Z' }, ahora)).toBe(false);
  });
});

describe('texto de WhatsApp de la selección', () => {
  it('singular, plural y mensaje opcional', () => {
    expect(textoWhatsappSeleccion('Ana', 1, 'https://x/s/1', null)).toBe('Hola Ana! Te comparto una propiedad que puede interesarte.\n\nhttps://x/s/1');
    expect(textoWhatsappSeleccion('Ana', 3, 'https://x/s/1', '  Mirá la segunda ')).toBe('Hola Ana! Te comparto 3 propiedades que pueden interesarte.\n\nMirá la segunda\n\nhttps://x/s/1');
  });
});
