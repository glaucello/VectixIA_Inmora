// App del agente (bloque 9): cómo llegar, plazo de la llave, lo que sigue en el día, barra del teléfono e instalación.
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { repartirBarra } from '@/components/shell/Navegacion';
import { claveSiguiente, devolucionPrevista, urlComoLlegar } from '@/dominio/app-agente';
import { PERMISOS, unirPermisos } from '@/dominio/permisos';
import { TEMA_INICIAL, type Tema } from '@/dominio/tema';
import { codigoServiceWorker, iconoApp, manifiesto } from '@/server/servicios/app-instalable';
import { menuPara } from '@/server/servicios/menu';

describe('cómo llegar', () => {
  const destino = (u: string) => new URL(u).searchParams.get('destination');

  it('usa el punto solo si la posición exacta está confirmada', () => {
    expect(destino(urlComoLlegar({ direccion: 'Calle 7 1234', zona: 'La Plata', punto: { lat: -34.9, lon: -57.9 } }))).toBe('-34.9,-57.9');
    expect(destino(urlComoLlegar({ direccion: 'Calle 7 1234', zona: 'La Plata, Buenos Aires', punto: null }))).toBe('Calle 7 1234, La Plata, Buenos Aires, Argentina');
  });
  it('sin dirección, va a la zona', () => {
    expect(destino(urlComoLlegar({ direccion: null, zona: 'Gonnet', punto: null }))).toBe('Gonnet, Argentina');
  });
});

describe('plazo para devolver la llave', () => {
  it('3 horas después de la visita, o de ahora si se retira tarde', () => {
    expect(devolucionPrevista('2026-12-13T14:00:00.000Z', new Date('2026-12-13T12:00:00Z'))).toBe('2026-12-13T17:00:00.000Z');
    expect(devolucionPrevista('2026-12-13T14:00:00.000Z', new Date('2026-12-13T16:00:00Z'))).toBe('2026-12-13T19:00:00.000Z');
  });
});

describe('lo que sigue en el día', () => {
  const v = (id: number, inicio: string, fin: string, estado = 'confirmada') => ({ id, inicio, fin, estado }) as never;
  const ahora = new Date('2026-12-13T15:00:00Z');

  it('la primera sin terminar, sea visita o tasación', () => {
    const visitas = [v(1, '2026-12-13T13:00:00Z', '2026-12-13T13:45:00Z'), v(2, '2026-12-13T18:00:00Z', '2026-12-13T18:45:00Z')];
    expect(claveSiguiente({ visitas, tasaciones: [v(9, '2026-12-13T16:00:00Z', '2026-12-13T17:00:00Z', 'agendada')] }, ahora)).toBe('t9');
    expect(claveSiguiente({ visitas, tasaciones: [] }, ahora)).toBe('v2');
  });
  it('la que está en curso cuenta; las que ya tienen resultado, no', () => {
    expect(claveSiguiente({ visitas: [v(1, '2026-12-13T14:45:00Z', '2026-12-13T15:30:00Z', 'realizada'), v(2, '2026-12-13T14:50:00Z', '2026-12-13T15:10:00Z')], tasaciones: [] }, ahora)).toBe('v2');
    expect(claveSiguiente({ visitas: [], tasaciones: [] }, ahora)).toBeNull();
  });
});

describe('barra inferior del teléfono', () => {
  it('con muchas secciones deja las 4 de la calle y el resto en "Más", sin las de configuración', () => {
    const admin = menuPara({ permisos: unirPermisos(PERMISOS.map((permiso) => ({ permiso, alcance: 'todos' }))) });
    const { barra, resto } = repartirBarra(admin);
    expect(barra.map((i) => i.href)).toEqual(['/hoy', '/agenda', '/propiedades', '/personas']);
    expect(resto.map((i) => i.href)).toEqual(['/panel', '/demanda', '/captacion', '/tasaciones']);
  });
  it('con 5 o menos van todas, en el orden del menú', () => {
    const { barra, resto } = repartirBarra(menuPara({ permisos: unirPermisos([{ permiso: 'propiedades.ver', alcance: 'todos' }, { permiso: 'personas.ver', alcance: 'todos' }]) }));
    expect(barra.map((i) => i.href)).toEqual(['/panel', '/propiedades', '/personas']);
    expect(resto).toEqual([]);
  });
});

describe('app instalable con la marca aplicada', () => {
  const tema: Tema = { ...TEMA_INICIAL, nombreComercial: 'Sur & Río <Prop>', marca: { ...TEMA_INICIAL.marca, colorFondo: '#FAFAF5' }, version: '7-3' };

  it('el manifiesto lleva nombre, colores e íconos de la marca y abre en Mi día', () => {
    const m = manifiesto(tema);
    expect(m).toMatchObject({ name: 'Sur & Río <Prop>', start_url: '/hoy', scope: '/', display: 'standalone', background_color: '#FAFAF5' });
    expect(m.icons!.map((i) => [i.sizes, i.purpose])).toEqual([['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]);
    expect(m.icons!.every((i) => i.src.endsWith('?v=7-3'))).toBe(true);
  });

  it('los íconos salen cuadrados, del tamaño pedido y sin transparencia', async () => {
    for (const [clave, lado] of [['180', 180], ['192', 192], ['recortable-512', 512]] as const) {
      const m = await sharp(await iconoApp(tema, clave)).metadata();
      expect(m).toMatchObject({ format: 'png', width: lado, height: lado, hasAlpha: false });
    }
  });

  it('el service worker no guarda nada en el teléfono y escapa el nombre', () => {
    const js = codigoServiceWorker(tema);
    expect(() => new Function(js)).not.toThrow();
    expect(js).not.toMatch(/caches|indexedDB/);
    expect(js).not.toContain('<Prop>');
  });

  it('sin señal contesta la página propia; lo que no es una página no lo toca', async () => {
    const oyentes: Record<string, (e: unknown) => void> = {};
    const propio = { addEventListener: (t: string, f: (e: unknown) => void) => (oyentes[t] = f), skipWaiting: () => undefined, clients: { claim: () => undefined } };
    new Function('self', 'fetch', codigoServiceWorker(tema))(propio, () => Promise.reject(new TypeError('sin red')));
    let respuesta: Promise<Response> | null = null;
    const evento = (mode: string) => ({ request: { mode, method: 'GET' }, respondWith: (r: Promise<Response>) => (respuesta = r) });
    oyentes.fetch!(evento('cors'));
    expect(respuesta).toBeNull();
    oyentes.fetch!(evento('navigate'));
    const r = await respuesta!;
    expect((r as Response).status).toBe(503);
    expect(await (r as Response).text()).toContain('Sin conexión');
  });
});
