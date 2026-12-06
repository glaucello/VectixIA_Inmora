// Identidad de marca: manuales, borradores, publicación y un solo manual aplicado.
import { beforeAll, describe, expect, it } from 'vitest';
import * as manuales from '@/app/api/v1/marca/manuales/route';
import * as manual from '@/app/api/v1/marca/manuales/[id]/route';
import * as aplicar from '@/app/api/v1/marca/manuales/[id]/aplicar/route';
import * as archivar from '@/app/api/v1/marca/manuales/[id]/archivar/route';
import * as borrador from '@/app/api/v1/marca/manuales/[id]/borrador/route';
import * as publicar from '@/app/api/v1/marca/manuales/[id]/publicar/route';
import { DATOS_VECTIXIA, type DatosMarca } from '@/dominio/marca';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
});

const URL = '/api/v1/marca/manuales';
const p = (id: number) => ({ params: { id: String(id) } });
const crear = (nombre: string, extra: Record<string, unknown> = {}) =>
  admin.nav.pedir(manuales.POST, URL, { cuerpo: { nombre, descripcion: null, ...extra } });
const detalle = async (id: number) => (await admin.nav.pedir(manual.GET as never, `${URL}/${id}`, { metodo: 'GET', ...p(id) })).datos;
const guardar = (id: number, d: Partial<DatosMarca>) =>
  admin.nav.pedir(borrador.PUT as never, `${URL}/${id}/borrador`, { metodo: 'PUT', cuerpo: { ...DATOS_VECTIXIA, ...d }, ...p(id) });
const aplicado = async () => (await consulta<{ id: number }>('SELECT id FROM manuales_marca WHERE aplicado = 1')).map((f) => f.id);

describe('identidad de marca', () => {
  it('un manual nuevo arranca con un borrador copiado del aplicado', async () => {
    const r = await crear('Campaña de verano');
    expect(r.estado).toBe(201);
    const d = await detalle(r.datos.id);
    expect(d.estado).toBe('borrador');
    expect(d.version).toBe(1);
    expect(d.manual.versionPublicada).toBeNull();
    expect(d.datos.colorPrimario).toBe('#142B4A');
    expect(d.datos.nombreComercial).toBe('VectixIA Inmora');
  });

  it('el nombre del manual no se repite', async () => {
    await crear('Repetido');
    const r = await crear('Repetido');
    expect(r.estado).toBe(409);
    expect(r.datos.error.codigo).toBe('nombre_repetido');
  });

  it('guardar normaliza colores; con contraste malo se guarda pero no se publica', async () => {
    const { id } = (await crear('Ilegible')).datos;
    const g = await guardar(id, { colorPrimario: '#eee', colorFondo: '#ffffff', colorTexto: '#f5f5f5' });
    expect(g.estado).toBe(200);
    expect(g.datos.revision.errores.length).toBeGreaterThan(0);
    expect((await detalle(id)).datos.colorPrimario).toBe('#EEEEEE');
    const pub = await admin.nav.pedir(publicar.POST as never, `${URL}/${id}/publicar`, p(id));
    expect(pub.estado).toBe(400);
    expect(pub.datos.error.codigo).toBe('marca_ilegible');
  });

  it('rechaza colores mal escritos y fuentes fuera del catálogo', async () => {
    const { id } = (await crear('Datos malos')).datos;
    expect((await guardar(id, { colorPrimario: 'azul' })).estado).toBe(400);
    const f = await guardar(id, { fuenteTitulos: 'comic-sans' });
    expect(f.estado).toBe(400);
    expect(f.datos.error.codigo).toBe('fuente_invalida');
    expect((await admin.nav.pedir(borrador.PUT as never, `${URL}/${id}/borrador`, { metodo: 'PUT', cuerpo: { ...DATOS_VECTIXIA, extra: 1 }, ...p(id) })).estado).toBe(400);
  });

  it('publicar, aplicar y volver a editar: uno solo aplicado y la versión anterior queda archivada', async () => {
    const { id } = (await crear('Marca propia')).datos;
    // Sin publicar no se puede aplicar.
    expect((await admin.nav.pedir(aplicar.POST as never, `${URL}/${id}/aplicar`, p(id))).datos.error.codigo).toBe('sin_publicada');

    expect((await guardar(id, { nombreComercial: 'Inmobiliaria Sur', colorPrimario: '#1F4D3A', colorSecundario: '#C9A227' })).estado).toBe(200);
    expect((await admin.nav.pedir(publicar.POST as never, `${URL}/${id}/publicar`, p(id))).estado).toBe(200);
    expect((await admin.nav.pedir(aplicar.POST as never, `${URL}/${id}/aplicar`, p(id))).estado).toBe(200);
    expect(await aplicado()).toEqual([id]);

    // Editar de nuevo crea la versión 2 como borrador; la 1 sigue publicada hasta publicar la 2.
    await guardar(id, { nombreComercial: 'Inmobiliaria Sur', colorPrimario: '#1F4D3A', colorSecundario: '#C9A227', eslogan: 'Nuevo' });
    let d = await detalle(id);
    expect([d.version, d.estado, d.manual.versionPublicada]).toEqual([2, 'borrador', 1]);
    await admin.nav.pedir(publicar.POST as never, `${URL}/${id}/publicar`, p(id));
    d = await detalle(id);
    expect(d.historial.map((v: { version: number; estado: string }) => `${v.version}:${v.estado}`).sort()).toEqual(['1:archivada', '2:publicada']);

    // El aplicado no se archiva; volver a aplicar el de VectixIA deja uno solo.
    expect((await admin.nav.pedir(archivar.POST as never, `${URL}/${id}/archivar`, { cuerpo: { archivado: true }, ...p(id) })).estado).toBe(409);
    expect((await admin.nav.pedir(aplicar.POST as never, `${URL}/1/aplicar`, p(1))).estado).toBe(200);
    expect(await aplicado()).toEqual([1]);

    const audit = await consulta<{ accion: string }>("SELECT accion FROM auditoria WHERE entidad = 'manual_marca' AND entidad_id = ? ORDER BY id", [id]);
    expect(audit.map((a) => a.accion)).toEqual(
      expect.arrayContaining(['marca.manual_crear', 'marca.borrador_guardar', 'marca.publicar', 'marca.aplicar']),
    );
  });

  it('descartar el borrador vuelve a la versión publicada', async () => {
    const { id } = (await crear('Para descartar')).datos;
    // Sin versión publicada no hay a qué volver.
    expect((await admin.nav.pedir(borrador.DELETE as never, `${URL}/${id}/borrador`, { metodo: 'DELETE', ...p(id) })).estado).toBe(409);
    await admin.nav.pedir(publicar.POST as never, `${URL}/${id}/publicar`, p(id));
    await guardar(id, { eslogan: 'Cambio que no va' });
    expect((await admin.nav.pedir(borrador.DELETE as never, `${URL}/${id}/borrador`, { metodo: 'DELETE', ...p(id) })).estado).toBe(200);
    const d = await detalle(id);
    expect([d.estado, d.datos.eslogan]).toEqual(['publicada', DATOS_VECTIXIA.eslogan]);
  });

  it('archivar saca el manual de la edición y recuperar lo devuelve', async () => {
    const { id } = (await crear('Viejo')).datos;
    expect((await admin.nav.pedir(archivar.POST as never, `${URL}/${id}/archivar`, { cuerpo: { archivado: true }, ...p(id) })).estado).toBe(200);
    expect((await guardar(id, {})).datos.error.codigo).toBe('archivado');
    expect((await admin.nav.pedir(archivar.POST as never, `${URL}/${id}/archivar`, { cuerpo: { archivado: false }, ...p(id) })).estado).toBe(200);
    expect((await guardar(id, {})).estado).toBe(200);
  });

  it('un manual que no existe responde 404', async () => {
    expect((await admin.nav.pedir(manual.GET as never, `${URL}/999999`, { metodo: 'GET', ...p(999999) })).estado).toBe(404);
  });

  it('el agente no ve ni toca la marca', async () => {
    expect((await agente.nav.pedir(manuales.GET as never, URL, { metodo: 'GET' })).estado).toBe(403);
    expect((await agente.nav.pedir(aplicar.POST as never, `${URL}/1/aplicar`, p(1))).estado).toBe(403);
  });
});

describe('logos del manual', async () => {
  const logos = await import('@/app/api/v1/marca/manuales/[id]/logos/[variante]/route');
  const publico = await import('@/app/api/v1/marca/logo/[variante]/route');
  const { existsSync } = await import('node:fs');
  const path = await import('node:path');
  const { pngDePrueba } = await import('../png');
  const { NextRequest } = await import('next/server');

  const subir = (id: number, variante: string, contenido: Buffer, s = admin) => {
    const f = new FormData();
    f.append('archivo', new Blob([new Uint8Array(contenido)], { type: 'image/png' }), 'logo.png');
    return s.nav.pedir(logos.POST as never, `${URL}/${id}/logos/${variante}`, { formulario: f, params: { id: String(id), variante } });
  };
  const ver = (id: number, variante: string) =>
    admin.nav.pedir(logos.GET as never, `${URL}/${id}/logos/${variante}`, { metodo: 'GET', params: { id: String(id), variante } });
  const logoPublico = (variante: string) =>
    publico.GET(new NextRequest(`http://localhost:3000/api/v1/marca/logo/${variante}`), { params: Promise.resolve({ variante }) });
  const enDisco = (relativa: string) => existsSync(path.join(process.env.UPLOADS_DIR!, relativa));

  it('subir un logo lo deja en el borrador; publicado y aplicado, lo sirve la ruta pública', async () => {
    const { id } = (await crear('Con logo')).datos;
    const png = pngDePrueba(600, 150, 32);
    expect((await subir(id, 'principal', png)).estado).toBe(201);
    const d = await detalle(id);
    expect(d.estado).toBe('borrador');
    expect(d.logos.principal).toMatch(/^marca\/[0-9a-f-]{36}\.png$/);
    expect(enDisco(d.logos.principal)).toBe(true);
    const r = await ver(id, 'principal');
    expect(r.estado).toBe(200);
    expect(r.res.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await r.res.arrayBuffer()).equals(png)).toBe(true);

    // Antes de aplicarlo, el sitio no tiene logo propio.
    expect((await logoPublico('principal')).status).toBe(404);
    await admin.nav.pedir(publicar.POST as never, `${URL}/${id}/publicar`, p(id));
    await admin.nav.pedir(aplicar.POST as never, `${URL}/${id}/aplicar`, p(id));
    const pub = await logoPublico('principal');
    expect(pub.status).toBe(200);
    expect(pub.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await logoPublico('negativo')).status).toBe(404);
    expect((await logoPublico('../../etc')).status).toBe(404);

    // Editar de nuevo: el borrador nuevo conserva el logo publicado.
    await guardar(id, { nombreComercial: 'Con logo' });
    expect((await detalle(id)).logos.principal).toBe(d.logos.principal);
    await admin.nav.pedir(aplicar.POST as never, `${URL}/1/aplicar`, p(1));
  });

  it('rechaza archivos que no son imagen y un isotipo alargado', async () => {
    const { id } = (await crear('Logo malo')).datos;
    const r = await subir(id, 'principal', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'));
    expect([r.estado, r.datos.error.codigo]).toEqual([400, 'logo_invalido']);
    expect((await subir(id, 'isotipo', pngDePrueba(600, 150))).estado).toBe(400);
    expect((await subir(id, 'fondo', pngDePrueba(600, 150))).estado).toBe(400);
    expect((await detalle(id)).logos).toEqual({ principal: null, negativo: null, isotipo: null });
  });

  it('reemplazar, quitar o descartar borra del disco los archivos que ya nadie usa', async () => {
    const { id } = (await crear('Logos que van y vienen')).datos;
    await admin.nav.pedir(publicar.POST as never, `${URL}/${id}/publicar`, p(id));
    await subir(id, 'isotipo', pngDePrueba(200, 200));
    const primero = (await detalle(id)).logos.isotipo;
    await subir(id, 'isotipo', pngDePrueba(256, 256));
    const segundo = (await detalle(id)).logos.isotipo;
    expect(enDisco(primero)).toBe(false);
    expect(enDisco(segundo)).toBe(true);
    // Descartar el borrador: el logo solo estaba ahí, se borra.
    expect((await admin.nav.pedir(borrador.DELETE as never, `${URL}/${id}/borrador`, { metodo: 'DELETE', ...p(id) })).estado).toBe(200);
    expect(enDisco(segundo)).toBe(false);
    // Quitar uno publicado: el archivo sigue (lo usa la versión publicada) hasta que se reemplace.
    await subir(id, 'isotipo', pngDePrueba(200, 200));
    await admin.nav.pedir(publicar.POST as never, `${URL}/${id}/publicar`, p(id));
    const publicado = (await detalle(id)).logos.isotipo;
    expect((await admin.nav.pedir(logos.DELETE as never, `${URL}/${id}/logos/isotipo`, { metodo: 'DELETE', params: { id: String(id), variante: 'isotipo' } })).estado).toBe(200);
    expect((await detalle(id)).logos.isotipo).toBeNull();
    expect(enDisco(publicado)).toBe(true);
  });

  it('el agente no puede subir logos', async () => {
    expect((await subir(1, 'principal', pngDePrueba(600, 150), agente)).estado).toBe(403);
  });
});
