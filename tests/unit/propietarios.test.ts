import { describe, expect, it } from 'vitest';
import { ESTADOS_PROPIEDAD } from '@/dominio/propiedades';
import { aNumero, claveDireccion, DatosAltaDueno, ESTADO_PARA_DUENO, nombreDocumento, tipoDeArchivo } from '@/dominio/propietarios';

const bytes = (...b: number[]) => new Uint8Array([...b, ...Array(12).fill(0)]);

describe('documentos del propietario', () => {
  it('reconoce el tipo por el contenido, no por el nombre', () => {
    expect(tipoDeArchivo(new TextEncoder().encode('%PDF-1.7\n…'))?.mime).toBe('application/pdf');
    expect(tipoDeArchivo(bytes(0xff, 0xd8, 0xff, 0xe0))?.extension).toBe('jpg');
    expect(tipoDeArchivo(bytes(0x89, 0x50, 0x4e, 0x47))?.extension).toBe('png');
    expect(tipoDeArchivo(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))?.extension).toBe('webp');
    expect(tipoDeArchivo(new TextEncoder().encode('<html><script>'))).toBeNull();
    expect(tipoDeArchivo(bytes(0x50, 0x4b, 0x03, 0x04))).toBeNull();
  });

  it('el nombre a mostrar no trae rutas ni caracteres raros', () => {
    expect(nombreDocumento('C:\\Users\\ana\\Escritura final.pdf')).toBe('Escritura final.pdf');
    expect(nombreDocumento('../../etc/<pass>wd')).toBe('pass wd');
    expect(nombreDocumento('a\u0000b"c.pdf')).toBe('a b c.pdf');
    expect(nombreDocumento('   ')).toBe('Documento');
    expect(nombreDocumento('x'.repeat(300))).toHaveLength(200);
  });
});

describe('alta desde el sitio', () => {
  it('lee los números como se escriben acá', () => {
    expect(aNumero('1.200')).toBe(1200);
    expect(aNumero('85,5')).toBe(85.5);
    expect(aNumero('1.200,50')).toBe(1200.5);
    expect(aNumero('$ 150.000')).toBe(150000);
    expect(aNumero('120000')).toBe(120000);
    expect(aNumero('  ')).toBeNull();
    expect(aNumero('dos')).toBeNaN();
    expect(aNumero('-3')).toBeNaN();
  });

  it('la misma dirección escrita distinto da la misma clave', () => {
    const a = claveDireccion({ calle: 'Av. Belgrano', altura: '1234', piso: '3', depto: 'B' });
    expect(claveDireccion({ calle: 'belgrano', altura: '1234', piso: '3', depto: 'b' })).toBe(a);
    expect(claveDireccion({ calle: 'Avenida  Belgrano', altura: '1.234', piso: '3°', depto: 'B' })).toBe(a);
    expect(claveDireccion({ calle: 'Belgrano', altura: '1234', piso: '4', depto: 'B' })).not.toBe(a);
    expect(claveDireccion({ calle: 'Calle Güemes', altura: '50' })).toBe(claveDireccion({ calle: 'guemes', altura: '50' }));
  });

  const base = {
    operacion: 'venta',
    tipoId: 1,
    ubicacionId: 2,
    calle: 'Belgrano',
    altura: '1234',
    piso: null,
    depto: null,
    ambientes: 3,
    dormitorios: 2,
    banos: 1,
    cocheras: null,
    supCubierta: 70,
    supTotal: 80,
    antiguedad: null,
    amenities: [],
    preferencia: 'propio',
    precio: 120000,
    moneda: 'USD',
    expensas: null,
    descripcion: null,
    telefono: null,
  };

  it('pide precio solo si el dueño quiere fijarlo y controla superficies', () => {
    expect(DatosAltaDueno.safeParse(base).success).toBe(true);
    expect(DatosAltaDueno.safeParse({ ...base, preferencia: 'tasar', precio: null }).success).toBe(true);
    const sinPrecio = DatosAltaDueno.safeParse({ ...base, precio: null });
    expect(sinPrecio.success).toBe(false);
    expect(sinPrecio.error?.issues[0]?.path).toEqual(['precio']);
    expect(DatosAltaDueno.safeParse({ ...base, supTotal: 60 }).error?.issues[0]?.path).toEqual(['supTotal']);
    expect(DatosAltaDueno.safeParse({ ...base, captadorId: 4 }).success).toBe(false);
    expect(DatosAltaDueno.safeParse({ ...base, calle: ' ' }).success).toBe(false);
  });

  it('cada estado tiene su texto para el dueño', () => {
    for (const e of ESTADOS_PROPIEDAD) expect(ESTADO_PARA_DUENO[e].nombre).toBeTruthy();
  });
});
