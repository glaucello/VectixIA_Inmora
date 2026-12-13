// Ficha de la propiedad en PDF: características, expensas, texto sin emojis y armado con y sin datos.
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { caracteristicasFicha, expensasFicha, type FichaPortal } from '@/dominio/portal-busqueda';
import { TEMA_INICIAL } from '@/dominio/tema';
import { fichaPdf, sinEmojis, type DatosFichaPdf } from '@/server/pdf/ficha';

const f: FichaPortal = {
  id: 1, codigo: 'P-0001', slug: 'p-0001-depto', titulo: 'Departamento 3 ambientes', tipo: 'Departamento', ubicacion: 'Palermo, CABA', estado: 'activa', destacada: false,
  ambientes: 3, dormitorios: 2, banos: 1, cocheras: 0, supCubierta: 68.5, supTotal: null, foto: null, descripcion: null, toilettes: null, supSemicubierta: null, supTerreno: null,
  aEstrenar: false, antiguedad: 0, disposicion: 'frente', orientacion: null, conservacion: 'muy_bueno', expensas: null, expensasExtra: null, monedaExpensas: null,
  operaciones: [], amenities: [], medios: [], videoUrl: null, tour360Url: null, ubicacionPublica: 'aproximada', punto: null, migas: [], publicadaEn: null, actualizadaEn: '2026-12-13T00:00:00Z',
} as unknown as FichaPortal;

const datos = (x: Partial<DatosFichaPdf> = {}): DatosFichaPdf => ({
  tema: TEMA_INICIAL, logo: null, f, contacto: { telefono: null, whatsapp: null, email: null, textoLegal: null }, matriculado: null, portada: null, fotos: [], planos: [], enlace: null, qr: null, ahora: new Date('2026-12-13T15:00:00Z'), ...x,
});
const paginas = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

describe('datos de la ficha', () => {
  it('muestra solo las características cargadas', () => {
    expect(caracteristicasFicha(f)).toEqual([['Superficie cubierta', '68,5 m²'], ['Ambientes', 3], ['Dormitorios', 2], ['Baños', 1], ['Antigüedad', 'Menos de 1 año'], ['Disposición', 'Frente'], ['Estado', 'Muy bueno']]);
  });
  it('arma las expensas con su moneda', () => {
    expect(expensasFicha(f)).toBeNull();
    expect(expensasFicha({ expensas: 85000, expensasExtra: null, monedaExpensas: 'ARS' })).toBe('Expensas $ 85.000');
    expect(expensasFicha({ expensas: 100, expensasExtra: 20, monedaExpensas: 'USD' })).toBe('Expensas USD 100 + extraordinarias USD 20');
  });
  it('saca los emojis sin tocar el texto', () => {
    expect(sinEmojis('🏡 Casa en Gonnet 🇦🇷\n✅ 120 m², 3 amb. N° 4 – ¡Única! 👨‍👩‍👧')).toBe('Casa en Gonnet \n120 m², 3 amb. N° 4 – ¡Única!');
  });
});

describe('PDF', () => {
  it('con lo mínimo entra en una página', async () => {
    const pdf = await fichaPdf(datos());
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(paginas(pdf)).toBe(1);
  });
  it('con todo cargado pasa de página sin dejar hojas en blanco', async () => {
    const foto = await sharp({ create: { width: 800, height: 533, channels: 3, background: '#8899aa' } }).jpeg().toBuffer();
    const pdf = await fichaPdf(
      datos({
        f: { ...f, descripcion: 'Amplio y luminoso. '.repeat(60), operaciones: [{ operacion: 'venta', precio: 130000, moneda: 'USD', periodo: 'total', precioVisible: true, condiciones: 'Apto crédito' }, { operacion: 'alquiler', precio: 900000, moneda: 'ARS', periodo: 'mensual', precioVisible: true, condiciones: null }] },
        portada: foto, fotos: Array(5).fill(foto), planos: [foto], contacto: { telefono: '221 555-0000', whatsapp: '+5492215550000', email: 'hola@ejemplo.com', textoLegal: 'Texto legal.' }, matriculado: { nombre: 'Ana Pérez', matricula: '1234', colegio: 'CUCICBA' },
      }),
    );
    expect(paginas(pdf)).toBe(3);
  });
});
