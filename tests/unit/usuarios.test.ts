import { describe, expect, it } from 'vitest';
import { claveDeRol, conAlcance } from '@/dominio/usuarios';

describe('reglas de usuarios y roles', () => {
  it('la clave de un rol nuevo sale del nombre, sin tildes ni símbolos', () => {
    expect(claveDeRol('Agente júnior')).toBe('agente-junior');
    expect(claveDeRol('  Cobranzas / Alquileres!! ')).toBe('cobranzas-alquileres');
    expect(claveDeRol('???')).toBe('rol');
    expect(claveDeRol('x'.repeat(80))).toHaveLength(32);
  });
  it('el alcance (propios, sucursal, todos) solo aplica a propiedades, clientes y operaciones', () => {
    expect(conAlcance('inventario')).toBe(true);
    expect(conAlcance('crm')).toBe(true);
    expect(conAlcance('configuracion')).toBe(false);
    expect(conAlcance('reportes')).toBe(false);
  });
});
