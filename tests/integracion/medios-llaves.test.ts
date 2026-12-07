// Fotos (subida, portada, orden, borrado, portal) y llaves (llaveros, movimientos, tablero y avisos).
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as mediosRuta from '@/app/api/v1/propiedades/[id]/medios/route';
import * as ordenRuta from '@/app/api/v1/propiedades/[id]/medios/orden/route';
import * as medioRuta from '@/app/api/v1/propiedades/[id]/medios/[medioId]/route';
import * as imagenRuta from '@/app/api/v1/medios/[id]/[tamano]/route';
import * as imagenPublicaRuta from '@/app/api/v1/portal/medios/[id]/[tamano]/route';
import * as llavesPropRuta from '@/app/api/v1/propiedades/[id]/llaves/route';
import * as llavesRuta from '@/app/api/v1/llaves/route';
import * as llaveRuta from '@/app/api/v1/llaves/[id]/route';
import * as movRuta from '@/app/api/v1/llaves/[id]/movimientos/route';
import { avisarVencidas } from '@/server/servicios/llaves';
import { consulta, Navegador, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let otroAgente: Sesion;
let administracion: Sesion;
let propAgente: number;
let propAdmin: number;

const datos = () => ({
  tipoId: 1,
  ubicacionId: 0,
  titulo: null,
  calle: `Calle Foto ${Date.now().toString(36)}`,
  altura: '10',
  operaciones: [{ operacion: 'venta', precio: 100000, moneda: 'USD', periodo: 'total' }],
  amenities: [],
});

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  otroAgente = await sesionCon('agente');
  administracion = await sesionCon('administracion');
  const palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  const tipo = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  const crear = async (s: Sesion) => (await s.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', { cuerpo: { ...datos(), tipoId: tipo, ubicacionId: palermo } })).datos.id as number;
  propAgente = await crear(agente);
  propAdmin = await crear(admin);
});

const jpeg = (color = '#38a', ancho = 1600, alto = 1200) =>
  sharp({ create: { width: ancho, height: alto, channels: 3, background: color } })
    .withExif({ IFD0: { Make: 'Telefono' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '34/1 36/1 0/1' } })
    .jpeg()
    .toBuffer();

const p = (id: number, extra: Record<string, string> = {}) => ({ params: { id: String(id), ...extra } });
const subir = async (s: Sesion, id: number, contenido: Buffer, tipo = 'foto', nombre = 'foto.jpg') => {
  const f = new FormData();
  f.append('archivo', new Blob([new Uint8Array(contenido)], { type: 'image/jpeg' }), nombre);
  f.append('tipo', tipo);
  return s.nav.pedir(mediosRuta.POST as never, `/api/v1/propiedades/${id}/medios`, { formulario: f, ...p(id) });
};
const listar = async (s: Sesion, id: number) => (await s.nav.pedir(mediosRuta.GET as never, `/api/v1/propiedades/${id}/medios`, { metodo: 'GET', ...p(id) })).datos as { id: number; portada: boolean; orden: number; tipo: string; conMarcaAgua: boolean }[];
const imagen = (s: Sesion | Navegador, id: number, tamano: string) =>
  ('nav' in s ? s.nav : s).pedir(imagenRuta.GET as never, `/api/v1/medios/${id}/${tamano}`, { metodo: 'GET', params: { id: String(id), tamano } });
const publica = (id: number, tamano: string) => new Navegador().pedir(imagenPublicaRuta.GET as never, `/api/v1/portal/medios/${id}/${tamano}`, { metodo: 'GET', params: { id: String(id), tamano } });

describe('fotos', () => {
  let a: number;
  let b: number;
  let plano: number;

  it('el agente sube fotos a su propiedad: la primera es portada, sin GPS, en WebP', async () => {
    const r = await subir(agente, propAgente, await jpeg('#38a'));
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos).toMatchObject({ tipo: 'foto', portada: true, orden: 1, ancho: 1600, alto: 1200 });
    a = r.datos.id;
    b = (await subir(agente, propAgente, await jpeg('#a83'))).datos.id;
    plano = (await subir(agente, propAgente, await jpeg('#fff'), 'plano')).datos.id;
    const l = await listar(agente, propAgente);
    expect(l.map((x) => [x.id, x.portada])).toEqual([[a, true], [b, false], [plano, false]]);

    const img = await imagen(agente, a, 'media');
    expect(img.estado).toBe(200);
    expect(img.res.headers.get('content-type')).toBe('image/webp');
    const m = await sharp(Buffer.from(await img.res.arrayBuffer())).metadata();
    expect([m.format, m.width, m.exif]).toEqual(['webp', 1024, undefined]);
    const original = await imagen(agente, a, 'original');
    expect((await sharp(Buffer.from(await original.res.arrayBuffer())).metadata()).exif).toBeUndefined();
  });

  it('portada, orden y texto alternativo', async () => {
    const base = `/api/v1/propiedades/${propAgente}/medios`;
    expect((await agente.nav.pedir(medioRuta.PATCH as never, `${base}/${b}`, { metodo: 'PATCH', cuerpo: { portada: true }, ...p(propAgente, { medioId: String(b) }) })).estado).toBe(200);
    expect((await agente.nav.pedir(medioRuta.PATCH as never, `${base}/${plano}`, { metodo: 'PATCH', cuerpo: { portada: true }, ...p(propAgente, { medioId: String(plano) }) })).estado).toBe(400);
    await agente.nav.pedir(medioRuta.PATCH as never, `${base}/${a}`, { metodo: 'PATCH', cuerpo: { textoAlternativo: 'Living con balcón' }, ...p(propAgente, { medioId: String(a) }) });
    expect((await agente.nav.pedir(ordenRuta.PUT as never, `${base}/orden`, { metodo: 'PUT', cuerpo: { ids: [b, a, plano] }, ...p(propAgente) })).estado).toBe(200);
    // Una lista que no coincide con la actual (otra pestaña, una foto borrada) no se aplica a medias.
    expect((await agente.nav.pedir(ordenRuta.PUT as never, `${base}/orden`, { metodo: 'PUT', cuerpo: { ids: [b, a] }, ...p(propAgente) })).estado).toBe(409);
    const l = await listar(agente, propAgente);
    expect(l.map((x) => [x.id, x.portada])).toEqual([[b, true], [a, false], [plano, false]]);
    const [t] = await consulta<{ texto_alternativo: string }>('SELECT texto_alternativo FROM propiedad_medios WHERE id = ?', [a]);
    expect(t!.texto_alternativo).toBe('Living con balcón');
  });

  it('borrar la portada pasa la portada a la siguiente foto y borra los archivos', async () => {
    const [f] = await consulta<{ archivo_original: string }>('SELECT archivo_original FROM propiedad_medios WHERE id = ?', [b]);
    const carpeta = path.dirname(path.join(process.env.UPLOADS_DIR!, f!.archivo_original));
    expect(existsSync(carpeta)).toBe(true);
    const r = await agente.nav.pedir(medioRuta.DELETE as never, `/api/v1/propiedades/${propAgente}/medios/${b}`, { metodo: 'DELETE', ...p(propAgente, { medioId: String(b) }) });
    expect(r.estado).toBe(200);
    expect(existsSync(carpeta)).toBe(false);
    expect((await listar(agente, propAgente)).find((x) => x.portada)?.id).toBe(a);
  });

  it('rechaza archivos que no son imágenes', async () => {
    const r = await subir(agente, propAgente, Buffer.from('hola'), 'foto', 'virus.jpg');
    expect(r).toMatchObject({ estado: 400, datos: { error: { codigo: 'imagen_invalida' } } });
  });

  it('alcance: otro agente no ve ni toca las fotos; administración ve pero no sube', async () => {
    expect((await subir(otroAgente, propAgente, await jpeg())).estado).toBe(404);
    expect((await imagen(otroAgente, a, 'chica')).estado).toBe(404);
    expect((await imagen(administracion, a, 'chica')).estado).toBe(200);
    expect((await subir(administracion, propAgente, await jpeg())).estado).toBe(403);
    expect((await imagen(administracion, a, 'original')).estado).toBe(403);
  });

  it('el portal solo sirve fotos de propiedades publicadas, sin sesión y sin original', async () => {
    expect((await publica(a, 'media')).estado).toBe(404);
    await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${propAgente}/estado`, { cuerpo: { estado: 'activa' }, ...p(propAgente) });
    const r = await publica(a, 'media');
    expect(r.estado).toBe(200);
    expect(r.res.headers.get('cache-control')).toMatch(/public/);
    expect((await publica(a, 'original')).estado).toBe(404);
    expect((await publica(a, 'enorme')).estado).toBe(404);
  });

  it('con la marca de agua activa, la foto la lleva (y el plano no)', async () => {
    await consulta("UPDATE identidad_marca im JOIN manuales_marca m ON m.id = im.manual_id AND m.aplicado = 1 SET im.marca_agua_activa = 1 WHERE im.estado = 'publicada'");
    try {
      expect((await subir(admin, propAdmin, await jpeg('#000'))).datos.conMarcaAgua).toBe(true);
      expect((await subir(admin, propAdmin, await jpeg('#000'), 'plano')).datos.conMarcaAgua).toBe(false);
    } finally {
      await consulta("UPDATE identidad_marca SET marca_agua_activa = 0 WHERE estado = 'publicada'");
    }
  });
});

describe('llaves', () => {
  let llave: number;
  const nuevaLlave = (s: Sesion, id: number, codigo: string) => s.nav.pedir(llavesPropRuta.POST as never, `/api/v1/propiedades/${id}/llaves`, { cuerpo: { codigo, descripcion: null }, ...p(id) });
  const mover = (s: Sesion, id: number, cuerpo: Record<string, unknown>) => s.nav.pedir(movRuta.POST as never, `/api/v1/llaves/${id}/movimientos`, { cuerpo, ...p(id) });
  const ver = async (s: Sesion, id: number) => (await s.nav.pedir(llavesPropRuta.GET as never, `/api/v1/propiedades/${id}/llaves`, { metodo: 'GET', ...p(id) })).datos;
  const codigo = `L${Date.now().toString(36).slice(-6)}`;

  it('el agente carga un llavero en su propiedad; el número no se repite', async () => {
    const r = await nuevaLlave(agente, propAgente, codigo);
    expect(r.estado).toBe(201);
    llave = r.datos.id;
    const dup = await nuevaLlave(admin, propAdmin, codigo);
    expect(dup).toMatchObject({ estado: 409, datos: { error: { codigo: 'codigo_repetido' } } });
    expect(dup.datos.error.mensaje).toMatch(/P-\d{4}/);
    expect((await nuevaLlave(otroAgente, propAgente, `${codigo}x`)).estado).toBe(404);
  });

  it('retiro: hay que decir quién; después solo se puede devolver, entregar o marcar extraviada', async () => {
    expect((await mover(agente, llave, { tipo: 'retiro' })).datos.error.codigo).toBe('validacion');
    expect((await mover(agente, llave, { tipo: 'retiro', usuarioId: 99999999 })).datos.error.codigo).toBe('usuario_invalido');
    const ayer = new Date(Date.now() - 86_400_000).toISOString();
    expect((await mover(agente, llave, { tipo: 'retiro', usuarioId: agente.id, devolucionPrevista: ayer })).datos.error.codigo).toBe('fecha_pasada');
    const manana = new Date(Date.now() + 86_400_000).toISOString();
    expect((await mover(agente, llave, { tipo: 'retiro', usuarioId: agente.id, devolucionPrevista: manana, comentario: 'Visita con cliente' })).estado).toBe(201);
    expect((await mover(agente, llave, { tipo: 'retiro', tercero: 'Otro' })).datos.error.codigo).toBe('movimiento_invalido');
    const { llaves, puedeGestionar } = await ver(agente, propAgente);
    expect(puedeGestionar).toBe(true);
    expect(llaves[0]).toMatchObject({ estado: 'retirada', vencida: false, quien: expect.stringMatching(/Persona Prueba/) });
    expect(llaves[0].movimientos[0]).toMatchObject({ tipo: 'retiro', comentario: 'Visita con cliente' });
  });

  it('una llave vencida aparece primero en el tablero y se avisa una sola vez', async () => {
    await consulta("UPDATE llaves_movimientos SET devolucion_prevista = UTC_TIMESTAMP(3) - INTERVAL 1 HOUR WHERE llave_id = ? AND tipo = 'retiro'", [llave]);
    const t = await admin.nav.pedir(llavesRuta.GET, '/api/v1/llaves', { metodo: 'GET' });
    expect(t.datos[0]).toMatchObject({ id: llave, vencida: true, estado: 'retirada' });
    const antes = Number((await consulta<{ n: number }>("SELECT COUNT(*) n FROM notificaciones WHERE usuario_id = ? AND tipo = 'llave_vencida'", [agente.id]))[0]!.n);
    expect(await avisarVencidas()).toBeGreaterThanOrEqual(1);
    await avisarVencidas();
    const despues = Number((await consulta<{ n: number }>("SELECT COUNT(*) n FROM notificaciones WHERE usuario_id = ? AND tipo = 'llave_vencida'", [agente.id]))[0]!.n);
    expect(despues - antes).toBe(1);
    // El otro agente no ve llaves de propiedades ajenas en el tablero.
    const ajeno = await otroAgente.nav.pedir(llavesRuta.GET, '/api/v1/llaves', { metodo: 'GET' });
    expect((ajeno.datos as { id: number }[]).some((x) => x.id === llave)).toBe(false);
  });

  it('devolución, historial y borrado solo sin movimientos', async () => {
    expect((await mover(agente, llave, { tipo: 'devolucion' })).estado).toBe(201);
    const { llaves } = await ver(agente, propAgente);
    expect(llaves[0]).toMatchObject({ estado: 'en_oficina', quien: null, vencida: false });
    expect(llaves[0].movimientos.map((m: { tipo: string }) => m.tipo)).toEqual(['devolucion', 'retiro']);
    expect((await agente.nav.pedir(llaveRuta.DELETE as never, `/api/v1/llaves/${llave}`, { metodo: 'DELETE', ...p(llave) })).estado).toBe(409);
    const otra = (await nuevaLlave(agente, propAgente, `${codigo}b`)).datos.id;
    expect((await agente.nav.pedir(llaveRuta.PATCH as never, `/api/v1/llaves/${otra}`, { metodo: 'PATCH', cuerpo: { codigo: `${codigo}c`, descripcion: 'Portón' }, ...p(otra) })).estado).toBe(200);
    expect((await agente.nav.pedir(llaveRuta.DELETE as never, `/api/v1/llaves/${otra}`, { metodo: 'DELETE', ...p(otra) })).estado).toBe(200);
  });

  it('administración ve las llaves pero no las gestiona', async () => {
    const r = await ver(administracion, propAgente);
    expect(r.puedeGestionar).toBe(false);
    expect((await mover(administracion, llave, { tipo: 'extravio' })).estado).toBe(403);
  });
});

afterAll(async () => {
  await consulta("UPDATE identidad_marca SET marca_agua_activa = 0 WHERE estado = 'publicada'");
});
