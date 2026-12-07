// Procesamiento de fotos: tamaños, orientación, borrado de GPS/EXIF y marca de agua.
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { movimientosPosibles, MOVIMIENTO_DESDE } from '@/dominio/medios';
import { ImagenInvalida, procesarFoto } from '@/server/imagenes';

/** JPEG de prueba con GPS y datos de cámara en el EXIF, y orientación "girada 90°". */
const fotoDeCelular = (ancho = 4000, alto = 3000) =>
  sharp({ create: { width: ancho, height: alto, channels: 3, background: '#4a7' } })
    .withExif({ IFD0: { Make: 'Telefono', Model: 'Modelo X' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '34/1 36/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '58/1 22/1 0/1' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();

const logo = () => sharp({ create: { width: 400, height: 100, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toBuffer();

describe('procesarFoto', () => {
  it('la foto original trae GPS (control de la prueba)', async () => {
    const m = await sharp(await fotoDeCelular()).metadata();
    expect(m.exif).toBeDefined();
    expect(m.exif!.toString('latin1')).toMatch(/Telefono/);
    expect(m.orientation).toBe(6);
  });

  it('genera 3 WebP sin EXIF, aplica la orientación y respeta los anchos máximos', async () => {
    const r = await procesarFoto(await fotoDeCelular(), null);
    // Orientación 6: la foto apaisada pasa a vertical.
    expect([r.ancho, r.alto]).toEqual([3000, 4000]);
    const o = await sharp(r.original).metadata();
    expect(o.format).toBe('jpeg');
    expect(o.exif).toBeUndefined();
    for (const [t, max] of [['chica', 480], ['media', 1024], ['grande', 1920]] as const) {
      const m = await sharp(r.variantes[t]).metadata();
      expect(m.format).toBe('webp');
      expect(m.exif).toBeUndefined();
      expect(Math.max(m.width!, m.height!)).toBe(max);
      expect(m.height! > m.width!).toBe(true);
    }
  });

  it('no agranda fotos chicas', async () => {
    const r = await procesarFoto(await sharp({ create: { width: 800, height: 600, channels: 3, background: '#fff' } }).png().toBuffer(), null);
    expect((await sharp(r.variantes.grande).metadata()).width).toBe(800);
    expect((await sharp(r.variantes.chica).metadata()).width).toBe(480);
  });

  it('con marca de agua cambia la zona elegida en media y grande, no en la miniatura', async () => {
    const foto = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#000' } }).jpeg().toBuffer();
    const sin = await procesarFoto(foto, null);
    const con = await procesarFoto(foto, { logo: await logo(), posicion: 'inferior_derecha', opacidad: 60 });
    // stats() mide la imagen de entrada (ignora extract): se recorta primero a un buffer.
    const brillo = async (b: Buffer, zona: { left: number; top: number; width: number; height: number }) => (await sharp(await sharp(b).extract(zona).toBuffer()).stats()).channels[0]!.mean;
    // Media (1024 × 768): la marca va abajo a la derecha, con 3 % de margen.
    const abajoDerecha = { left: 850, top: 700, width: 100, height: 30 };
    const arribaIzquierda = { left: 20, top: 20, width: 100, height: 30 };
    expect(await brillo(con.variantes.media, abajoDerecha)).toBeGreaterThan(100);
    expect(await brillo(con.variantes.media, arribaIzquierda)).toBeLessThan(10);
    expect(await brillo(sin.variantes.media, abajoDerecha)).toBeLessThan(10);
    // La opacidad se respeta: blanco al 60 % sobre negro ≈ 153, no 255.
    expect(await brillo(con.variantes.media, { left: 880, top: 705, width: 40, height: 15 })).toBeLessThan(200);
    expect(await brillo(con.variantes.chica, { left: 400, top: 320, width: 50, height: 20 })).toBeLessThan(10);
  });

  it('rechaza lo que no es imagen y las imágenes diminutas', async () => {
    await expect(procesarFoto(Buffer.from('esto no es una foto'), null)).rejects.toThrow(ImagenInvalida);
    const mini = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#fff' } }).png().toBuffer();
    await expect(procesarFoto(mini, null)).rejects.toThrow(/muy chica/);
  });
});

describe('movimientos de llaves', () => {
  it('cada estado ofrece solo los movimientos que corresponden', () => {
    expect(movimientosPosibles('en_oficina')).toEqual(['retiro', 'entrega_propietario', 'extravio']);
    expect(movimientosPosibles('retirada')).toEqual(['devolucion', 'entrega_propietario', 'extravio']);
    expect(movimientosPosibles('extraviada')).toEqual(['devolucion']);
    expect(movimientosPosibles('devuelta_propietario')).toEqual(['devolucion']);
    expect(MOVIMIENTO_DESDE.retiro.hacia).toBe('retirada');
  });
});
