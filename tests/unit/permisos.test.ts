import { describe, expect, it } from 'vitest';
import { alcanceDe, tienePermiso, unirPermisos } from '@/dominio/permisos';
import { menuPara } from '@/server/servicios/menu';

describe('permisos de varios roles', () => {
  it('une los permisos y deja el alcance más amplio', () => {
    const p = unirPermisos([
      { permiso: 'propiedades.ver', alcance: 'propios' },
      { permiso: 'propiedades.ver', alcance: 'todos' },
      { permiso: 'personas.ver', alcance: 'sucursal' },
      { permiso: 'personas.ver', alcance: 'propios' },
    ]);
    expect(p).toEqual({ 'propiedades.ver': 'todos', 'personas.ver': 'sucursal' });
  });

  it('ignora permisos o alcances que el código no conoce', () => {
    expect(unirPermisos([{ permiso: 'todo.hacer', alcance: 'todos' }, { permiso: 'reportes.ver', alcance: 'mundo' }])).toEqual({});
  });

  it('tienePermiso y alcanceDe', () => {
    const u = { permisos: unirPermisos([{ permiso: 'visitas.gestionar', alcance: 'propios' }]) };
    expect(tienePermiso(u, 'visitas.gestionar')).toBe(true);
    expect(tienePermiso(u, 'comisiones.aprobar')).toBe(false);
    expect(alcanceDe(u, 'visitas.gestionar')).toBe('propios');
    expect(alcanceDe(u, 'comisiones.aprobar')).toBeNull();
  });
});

describe('menú del backoffice', () => {
  it('sin permisos queda solo el Panel', () => {
    expect(menuPara({ permisos: {} }).map((i) => i.href)).toEqual(['/panel']);
  });

  it('muestra cada sección solo con su permiso', () => {
    const u = { permisos: unirPermisos([{ permiso: 'propiedades.ver', alcance: 'propios' }, { permiso: 'marca.editar', alcance: 'todos' }]) };
    expect(menuPara(u).map((i) => i.href)).toEqual(['/panel', '/propiedades', '/marca']);
  });
});
