// Ficha en PDF: pública solo si está publicada, con su evento; desde el panel según el alcance, sin contarla.
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as publicaRuta from '@/app/api/v1/portal/propiedades/[codigo]/pdf/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as mediosRuta from '@/app/api/v1/propiedades/[id]/medios/route';
import * as internaRuta from '@/app/api/v1/propiedades/[id]/pdf/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import { codigoPara } from '@/dominio/propiedades';
import { consulta, Navegador, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let publicada: number;
let borrador: number;

const publica = (codigo: string, nav = new Navegador()) => nav.pedir(publicaRuta.GET as never, `/api/v1/portal/propiedades/${codigo}/pdf`, { metodo: 'GET', params: { codigo } });
const interna = (s: Sesion, id: number) => s.nav.pedir(internaRuta.GET as never, `/api/v1/propiedades/${id}/pdf`, { metodo: 'GET', params: { id: String(id) } });
const eventos = async (id: number) => (await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM eventos_portal WHERE propiedad_id = ? AND tipo = 'descarga_pdf'", [id]))[0]!.n;

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  const palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  const tipo = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  const crear = async () => {
    const r = await admin.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', {
      cuerpo: { tipoId: tipo, ubicacionId: palermo, titulo: 'Depto para el PDF', calle: 'Calle Secreta', altura: '99', amenities: [], operaciones: [{ operacion: 'venta', precio: 90000, moneda: 'USD', periodo: 'total' }] },
    });
    if (r.estado !== 201) throw new Error(JSON.stringify(r.datos));
    return r.datos.id as number;
  };
  [publicada, borrador] = [await crear(), await crear()];
  await admin.nav.pedir(estadoRuta.POST as never, `/x`, { cuerpo: { estado: 'activa' }, params: { id: String(publicada) } });
});

afterAll(() => consulta('UPDATE propiedades SET eliminado_en = NOW(3) WHERE id IN (?, ?)', [publicada, borrador]));

describe('ficha en PDF', () => {
  it('se baja sin sesión y cuenta una descarga por visitante y día', async () => {
    const nav = new Navegador();
    const r = await publica(codigoPara(publicada), nav);
    expect(r.estado).toBe(200);
    expect(r.res.headers.get('content-type')).toBe('application/pdf');
    expect(r.res.headers.get('content-disposition')).toContain(`${codigoPara(publicada).toLowerCase()}-depto-para-el-pdf.pdf`);
    expect(r.res.headers.get('x-robots-tag')).toBe('noindex');
    expect(Buffer.from(await r.res.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
    await publica(codigoPara(publicada), nav);
    expect(await eventos(publicada)).toBe(1);
  });

  it('una sin publicar, inexistente o mal escrita no existe para afuera', async () => {
    for (const c of [codigoPara(borrador), 'P-99999999', 'p-0001', '1', '../x']) expect((await publica(c)).estado, c).toBe(404);
  });

  it('desde el panel respeta el alcance, no suma descargas y avisa si falta publicarla', async () => {
    const antes = await eventos(publicada);
    expect((await interna(admin, publicada)).estado).toBe(200);
    expect(await eventos(publicada)).toBe(antes);
    expect((await interna(agente, publicada)).estado).toBe(404);
    const b = await interna(admin, borrador);
    expect(b.estado).toBe(409);
    expect(b.datos.error.codigo).toBe('no_publicada');
  });

  it('incluye las fotos y los planos, y se actualiza al sumarlos', async () => {
    const tamano = async () => Buffer.from(await (await publica(codigoPara(publicada))).res.arrayBuffer());
    const imagenes = (b: Buffer) => (b.toString('latin1').match(/\/Filter \/DCTDecode/g) ?? []).length;
    expect(imagenes(await tamano())).toBe(0);
    const jpg = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#38a' } }).jpeg().toBuffer();
    for (const tipo of ['foto', 'foto', 'plano']) {
      const d = new FormData();
      d.append('archivo', new Blob([new Uint8Array(jpg)], { type: 'image/jpeg' }), 'a.jpg');
      d.append('tipo', tipo);
      expect((await admin.nav.pedir(mediosRuta.POST as never, '/x', { formulario: d, params: { id: String(publicada) } })).estado).toBe(201);
    }
    expect(imagenes(await tamano())).toBe(3);
  });
});
