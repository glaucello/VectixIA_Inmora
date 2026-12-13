import { describe, expect, it } from 'vitest';
import { firmaMatriculado, normalizarCuit, normalizarWhatsapp, whatsappLegible } from '@/dominio/inmobiliaria';
import { DatosInmobiliaria, DatosMatriculado } from '@/server/esquemas/inmobiliaria';

const vacios = { razonSocial: '', cuit: '', domicilio: '', telefono: '', whatsapp: '', email: '', textoLegal: '' };

describe('datos de la inmobiliaria', () => {
  it('CUIT: acepta con o sin guiones y revisa el dígito verificador y el prefijo', () => {
    expect(normalizarCuit('30500010912')).toBe('30-50001091-2');
    expect(normalizarCuit(' 30-50001091-2 ')).toBe('30-50001091-2');
    expect(normalizarCuit('20-12345678-6')).toBe('20-12345678-6');
    for (const malo of ['30-50001091-3', '99-50001091-2', '3050001091', 'abc', '']) expect(normalizarCuit(malo)).toBeNull();
  });

  it('WhatsApp: cualquier forma de escribirlo da el número de wa.me, y lo que se muestra se puede volver a guardar', () => {
    for (const t of ['221 444-5566', '(0221) 15 444-5566', '+54 9 221 444 5566', '5492214445566']) expect(normalizarWhatsapp(t)).toBe('+5492214445566');
    const visible = whatsappLegible('+5492214445566');
    expect(visible).toContain('+54 9');
    expect(normalizarWhatsapp(visible)).toBe('+5492214445566');
    expect(normalizarWhatsapp('444-5566')).toBeNull();
  });

  it('lo vacío se guarda como nulo y cada error queda en su campo', () => {
    expect(Object.values(DatosInmobiliaria.parse(vacios)).every((v) => v === null)).toBe(true);
    const r = DatosInmobiliaria.safeParse({ ...vacios, cuit: '1', telefono: 'x', whatsapp: '12', email: 'mal' });
    expect(r.error!.issues.map((i) => i.path[0]).sort()).toEqual(['cuit', 'email', 'telefono', 'whatsapp']);
    expect(DatosInmobiliaria.parse({ ...vacios, telefono: ' (0221) 444-5566 ', email: 'Info@Ejemplo.com' })).toMatchObject({ telefono: '(0221) 444-5566', email: 'info@ejemplo.com' });
    expect(DatosMatriculado.safeParse({ nombre: ' ', matricula: '', colegio: '', jurisdiccion: '', principal: true, activo: true }).error!.issues).toHaveLength(2);
  });

  it('firma igual en el portal y los documentos, con o sin colegio', () => {
    expect(firmaMatriculado({ nombre: 'Ana Pérez', matricula: '1234', colegio: 'CUCICBA' })).toBe('Ana Pérez, matrícula 1234 (CUCICBA)');
    expect(firmaMatriculado({ nombre: 'Ana Pérez', matricula: '1234', colegio: null })).toBe('Ana Pérez, matrícula 1234');
  });
});
