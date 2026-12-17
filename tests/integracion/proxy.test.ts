// El proxy deja pasar sin sesión del equipo las páginas del sitio público (y las de la cuenta del
// buscador, que tiene su propia sesión); el resto del backoffice manda a renovar la sesión.
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from '@/proxy';

const pedir = (ruta: string) => proxy(new NextRequest(new URL(ruta, 'http://localhost:3000')));

describe('proxy', () => {
  it('el sitio y la cuenta del buscador son públicos', async () => {
    for (const ruta of ['/', '/buscar?op=venta', '/propiedad/p-0001-x', '/mi-cuenta', '/comparar?p=P-0001,P-0002', '/alertas/baja?a=1&f=x', '/portal/ingresar']) {
      const r = await pedir(ruta);
      expect(r.headers.get('location'), ruta).toBeNull();
    }
  });

  it('el backoffice pide la sesión del equipo', async () => {
    for (const ruta of ['/panel', '/propiedades', '/mi-cuentas', '/comparador']) {
      expect(new URL((await pedir(ruta)).headers.get('location')!).pathname, ruta).toBe('/api/v1/auth/renovar');
    }
  });
});
