import { describe, expect, it } from 'vitest';
import { faltantes, PLANTILLAS, rellenar } from '@/dominio/correos';
import { esperaReintento } from '@/server/servicios/cola';

describe('plantillas de correo', () => {
  it('rellena variables y deja vacías las que no vienen', () => {
    expect(rellenar('Hola {{nombre}}, {{ marca }} {{otra}}.', { nombre: 'Ana', marca: 'Inmora' })).toBe('Hola Ana, Inmora .');
  });
  it('informa las variables que faltan', () => {
    expect(faltantes(PLANTILLAS['portal.verificar_email'], { nombre: 'Ana' })).toEqual(['enlace', 'horas']);
  });
  it('los botones usan el enlace de la variable', () => {
    for (const p of Object.values(PLANTILLAS)) if ('boton' in p) expect(p.boton.url).toBe('{{enlace}}');
  });
});

describe('cola', () => {
  it('espera de reintento: 30 s, 1 min, 2 min… hasta 1 h', () => {
    expect([1, 2, 3, 4].map(esperaReintento)).toEqual([30, 60, 120, 240]);
    expect(esperaReintento(20)).toBe(3600);
  });
});
