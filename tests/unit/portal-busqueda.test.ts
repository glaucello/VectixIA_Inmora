// Funciones del portal que no tocan la base: URLs de la ficha, video y 360° embebidos, WhatsApp y precios.
import { describe, expect, it } from 'vitest';
import { codigoDeSlug, enlaceWhatsapp, precioCorto, recorridoEmbebido, segunBusqueda, slugFicha, urlFicha, videoEmbebido } from '@/dominio/portal-busqueda';

describe('URL de la ficha', () => {
  it('lleva el código y el título; del slug sale el código', () => {
    expect(slugFicha('P-0042', 'Casa 4 ambientes en Gonnet')).toBe('p-0042-casa-4-ambientes-en-gonnet');
    expect(urlFicha('P-0001', 'Depto. con balcón, ¡a estrenar!')).toBe('/propiedad/p-0001-depto-con-balcon-a-estrenar');
    expect(codigoDeSlug('p-0042-casa-en-gonnet')).toBe('P-0042');
    expect(codigoDeSlug('P-0042')).toBe('P-0042');
    expect(codigoDeSlug('casa-p-0042')).toBeNull();
    expect(codigoDeSlug('p-abc')).toBeNull();
  });
});

describe('video y 360°', () => {
  it('YouTube (sin cookies) y Vimeo se embeben; lo demás no', () => {
    expect(videoEmbebido('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(videoEmbebido('https://youtu.be/dQw4w9WgXcQ?t=3')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(videoEmbebido('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(videoEmbebido('https://vimeo.com/123456789')).toBe('https://player.vimeo.com/video/123456789');
    expect(videoEmbebido('https://evil.test/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(videoEmbebido('javascript:alert(1)')).toBeNull();
    expect(videoEmbebido('no es una url')).toBeNull();
  });
  it('Matterport y Kuula por HTTPS', () => {
    expect(recorridoEmbebido('https://my.matterport.com/show/?m=abc123XYZ')).toBe('https://my.matterport.com/show/?m=abc123XYZ');
    expect(recorridoEmbebido('https://kuula.co/share/collection/7abc')).toBe('https://kuula.co/share/collection/7abc');
    expect(recorridoEmbebido('http://kuula.co/share/collection/7abc')).toBeNull();
    expect(recorridoEmbebido('https://otro.test/360')).toBeNull();
  });
});

describe('operación que se muestra primero', () => {
  const venta = { operacion: 'venta' as const, precio: 168000, moneda: 'USD' as const, periodo: 'total' as const, precioVisible: true };
  const alquiler = { operacion: 'alquiler' as const, precio: 900000, moneda: 'ARS' as const, periodo: 'mensual' as const, precioVisible: true };
  const primera = (f: Parameters<typeof segunBusqueda>[1], ops = [venta, alquiler]) => segunBusqueda(ops, f)[0]!.operacion;
  it('la que se buscó va adelante y no se pierde ninguna', () => {
    expect(segunBusqueda([venta, alquiler], { operacion: 'alquiler' })).toEqual([alquiler, venta]);
    expect(primera({ operacion: 'venta' })).toBe('venta');
    expect(primera({})).toBe('venta');
  });
  it('también por moneda y por precio', () => {
    expect(primera({ moneda: 'ARS' })).toBe('alquiler');
    expect(primera({ moneda: 'ARS', precioMax: 1000000 })).toBe('alquiler');
    // Sin moneda elegida, el precio se entiende en dólares.
    expect(primera({ precioMin: 100000 })).toBe('venta');
    // Un precio oculto no cuenta como coincidencia: no se puede deducir desde afuera.
    expect(primera({ moneda: 'ARS', precioMax: 1000000 }, [venta, { ...alquiler, precioVisible: false }] as never)).toBe('venta');
  });
});

describe('WhatsApp y precios', () => {
  it('wa.me con el número sin signos y el texto codificado', () => {
    expect(enlaceWhatsapp('+54 9 221 555-0000', 'Hola, P-0001 & más')).toBe('https://wa.me/5492215550000?text=Hola%2C%20P-0001%20%26%20m%C3%A1s');
    expect(enlaceWhatsapp('123', 'x')).toBeNull();
  });
  it('precio corto para el pin del mapa', () => {
    const o = (precio: number | null, moneda: 'USD' | 'ARS' = 'USD', precioVisible = true) => ({ operacion: 'venta' as const, precio, moneda, periodo: 'total' as const, precioVisible });
    expect(precioCorto(o(128000))).toBe('USD 128k');
    expect(precioCorto(o(1500000, 'ARS'))).toBe('$ 1,5M');
    expect(precioCorto(o(950))).toBe('USD 950');
    // Un alquiler no se redondea a miles; casi un millón no dice "1000k".
    expect(precioCorto(o(1800))).toBe('USD 1.800');
    expect(precioCorto(o(999_900, 'ARS'))).toBe('$ 1M');
    expect(precioCorto(o(1_650_000))).toBe('USD 1,65M');
    expect(precioCorto(o(null))).toBe('Consultar');
    expect(precioCorto(o(100000, 'USD', false))).toBe('Consultar');
    expect(precioCorto(null)).toBe('Consultar');
  });
});
