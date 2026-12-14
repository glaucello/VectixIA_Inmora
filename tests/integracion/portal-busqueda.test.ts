// Portal público: búsqueda con filtros, mapa, ficha, autocompletar y eventos, sin sesión.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aQuery, filtrosDeQuery, type FiltrosPortal, type TarjetaPortal } from '@/dominio/portal-busqueda';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as buscarRuta from '@/app/api/v1/portal/propiedades/route';
import * as mapaRuta from '@/app/api/v1/portal/propiedades/mapa/route';
import * as ubicRuta from '@/app/api/v1/portal/ubicaciones/route';
import * as eventosRuta from '@/app/api/v1/portal/eventos/route';
import { ficha, publicadas } from '@/server/servicios/portal-busqueda';
import { pool } from '@/server/db';
import * as repo from '@/server/repos/portal-busqueda';
import { consulta, Navegador, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
const marca = Date.now().toString(36);
let zona: number; // barrio de prueba
let subzona: number; // sub-barrio adentro del barrio
let zonaMixta: number; // barrio con precios en pesos y en dólares
let tipoDepto: number;
let tipoCasa: number;
let amen: { id: number; clave: string }[];
const ids: Record<string, number> = {};

async function crear(nombre: string, d: Record<string, unknown>, estado: string | null = 'activa') {
  const r = await admin.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', {
    cuerpo: { tipoId: tipoDepto, ubicacionId: subzona, titulo: `${nombre} ${marca}`, calle: 'Calle Secreta', altura: '1234', amenities: [], ...d },
  });
  if (r.estado !== 201) throw new Error(JSON.stringify(r.datos));
  ids[nombre] = r.datos.id;
  if (estado) {
    const e = await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${r.datos.id}/estado`, { cuerpo: { estado }, params: { id: String(r.datos.id) } });
    if (e.estado !== 200) throw new Error(JSON.stringify(e.datos));
  }
}

beforeAll(async () => {
  admin = await sesionCon('admin');
  const palermo = (await consulta<{ id: number; padre_id: number }>("SELECT id, padre_id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!;
  const ins = async (padre: number, tipo: string, nombre: string, ruta: string) =>
    ((await consulta(`INSERT INTO ubicaciones (padre_id, tipo, nombre, slug, ruta, centro, activa) VALUES (?, ?, ?, ?, ?, ST_GeomFromText('POINT(-34.58 -58.43)', 4326), 1)`, [padre, tipo, nombre, nombre.toLowerCase(), ruta])) as unknown as { insertId: number }).insertId;
  zona = await ins(palermo.padre_id, 'barrio', `Zonaprueba${marca}`, `Zonaprueba${marca}, CABA`);
  subzona = await ins(zona, 'sub_barrio', `Subzona${marca}`, `Subzona${marca}, Zonaprueba${marca}, CABA`);
  zonaMixta = await ins(palermo.padre_id, 'barrio', `Zonamixta${marca}`, `Zonamixta${marca}, CABA`);
  tipoDepto = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  tipoCasa = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'casa'"))[0]!.id;
  amen = await consulta<{ id: number; clave: string }>('SELECT id, clave FROM amenities WHERE activo = 1 AND es_filtro = 1 ORDER BY id LIMIT 2');

  await crear('barato', { ambientes: 2, dormitorios: 1, supCubierta: 40, expensas: 50000, monedaExpensas: 'ARS', operaciones: [{ operacion: 'venta', precio: 90000, moneda: 'USD', periodo: 'total' }], amenities: [amen[0]!.id] });
  await crear('caro', {
    ambientes: 4,
    dormitorios: 3,
    supCubierta: 120,
    destacada: true,
    ubicacionPublica: 'exacta',
    operaciones: [
      { operacion: 'venta', precio: 300000, moneda: 'USD', periodo: 'total' },
      { operacion: 'alquiler', precio: 1500000, moneda: 'ARS', periodo: 'mensual' },
    ],
    amenities: amen.map((a) => a.id),
  });
  await crear('casa', { tipoId: tipoCasa, ubicacionId: zona, ambientes: 5, ubicacionPublica: 'oculta', operaciones: [{ operacion: 'venta', precio: null, moneda: 'USD', periodo: 'total' }] });
  await crear('reservada', { ambientes: 3, operaciones: [{ operacion: 'venta', precio: 150000, moneda: 'USD', periodo: 'total' }] });
  await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${ids.reservada}/estado`, { cuerpo: { estado: 'reservada' }, params: { id: String(ids.reservada) } });
  await crear('borrador', { ambientes: 3, operaciones: [{ operacion: 'venta', precio: 100000, moneda: 'USD', periodo: 'total' }] }, null);

  const alquiler = (precio: number | null, moneda: 'USD' | 'ARS') => ({ operacion: 'alquiler', precio, moneda, periodo: 'mensual' });
  await crear('pesos', { ubicacionId: zonaMixta, operaciones: [alquiler(950000, 'ARS')] });
  await crear('dolares', { ubicacionId: zonaMixta, operaciones: [alquiler(1800, 'USD')] });
  await crear('doble', { ubicacionId: zonaMixta, operaciones: [{ operacion: 'venta', precio: 168000, moneda: 'USD', periodo: 'total' }, alquiler(1200, 'USD')] });
  await crear('consultar', { ubicacionId: zonaMixta, operaciones: [alquiler(null, 'ARS')] });
});

afterAll(async () => {
  const lista = Object.values(ids);
  if (lista.length) await consulta(`UPDATE propiedades SET eliminado_en = NOW(3) WHERE id IN (${lista.join(',')})`);
  await consulta('UPDATE ubicaciones SET activa = 0 WHERE id IN (?, ?, ?)', [zona, subzona, zonaMixta]);
});

const visitante = () => new Navegador();
async function buscar(f: FiltrosPortal): Promise<{ filas: TarjetaPortal[]; total: number }> {
  const r = await visitante().pedir(buscarRuta.GET as never, `/api/v1/portal/propiedades${aQuery({ ubicacion: zona, ...f })}`, { metodo: 'GET' });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  return r.datos;
}
const nombres = (r: { filas: TarjetaPortal[] }) => r.filas.map((t) => t.titulo.split(' ')[0]).sort();

describe('búsqueda pública', () => {
  it('sin sesión: solo lo publicado, con la ubicación y sus hijas; nunca la dirección', async () => {
    const r = await buscar({});
    expect(nombres(r)).toEqual(['barato', 'caro', 'casa', 'reservada']);
    expect(r.total).toBe(4);
    expect(JSON.stringify(r)).not.toMatch(/Calle Secreta|1234/);
    // La destacada va primero en "más recientes".
    expect(r.filas[0]!.titulo).toMatch(/^caro/);
    expect(r.filas.find((t) => t.titulo.startsWith('reservada'))!.estado).toBe('reservada');
    expect(r.filas.find((t) => t.titulo.startsWith('caro'))!.slug).toMatch(/^p-\d+-caro-/);
  });

  it('filtra por operación, tipo, precio, ambientes, superficie, expensas y amenities', async () => {
    expect(nombres(await buscar({ operacion: 'alquiler' }))).toEqual(['caro']);
    expect(nombres(await buscar({ tipo: 'casa' }))).toEqual(['casa']);
    expect(nombres(await buscar({ ubicacion: subzona }))).toEqual(['barato', 'caro', 'reservada']);
    // La de precio "a consultar" no entra cuando se filtra por precio.
    expect(nombres(await buscar({ operacion: 'venta', precioMax: 160000 }))).toEqual(['barato', 'reservada']);
    expect(nombres(await buscar({ operacion: 'alquiler', moneda: 'ARS', precioMin: 1000000 }))).toEqual(['caro']);
    expect(nombres(await buscar({ operacion: 'alquiler', moneda: 'USD', precioMin: 1 }))).toEqual([]);
    expect(nombres(await buscar({ ambientes: 3 }))).toEqual(['caro', 'casa', 'reservada']);
    expect(nombres(await buscar({ dormitorios: 2 }))).toEqual(['caro']);
    expect(nombres(await buscar({ supMin: 50, supMax: 200 }))).toEqual(['caro']);
    // Sin expensas cargadas también entra.
    expect(nombres(await buscar({ expensasMax: 10000 }))).toEqual(['caro', 'casa', 'reservada']);
    expect(nombres(await buscar({ amenities: [amen[0]!.clave] }))).toEqual(['barato', 'caro']);
    expect(nombres(await buscar({ amenities: amen.map((a) => a.clave) }))).toEqual(['caro']);
    expect(nombres(await buscar({ destacadas: true }))).toEqual(['caro']);
  });

  it('ordena por precio y respeta la zona del mapa', async () => {
    const asc = await buscar({ operacion: 'venta', orden: 'precio_asc' });
    expect(asc.filas.map((t) => t.titulo.split(' ')[0])).toEqual(['barato', 'reservada', 'caro', 'casa']);
    const desc = await buscar({ operacion: 'venta', orden: 'precio_desc' });
    expect(desc.filas.map((t) => t.titulo.split(' ')[0])).toEqual(['caro', 'reservada', 'barato', 'casa']);
    expect((await buscar({ zona: { sur: -34.7, oeste: -58.6, norte: -34.4, este: -58.3 } })).total).toBe(3);
    expect((await buscar({ zona: { sur: 10, oeste: 10, norte: 11, este: 11 } })).total).toBe(0);
  });

  it('compara pesos y dólares con la cotización al ordenar por precio', async () => {
    const orden = async (o: 'precio_asc' | 'precio_desc', mep: number | null, extra: FiltrosPortal = {}) =>
      (await repo.buscar(pool(), { ubicacion: zonaMixta, operacion: 'alquiler', orden: o, ...extra }, mep)).filas.map((t) => t.titulo.split(' ')[0]);
    // $ 950.000 a 1.500 por dólar son USD 633: la más barata. Sin precio, siempre al final.
    expect(await orden('precio_asc', 1500)).toEqual(['pesos', 'doble', 'dolares', 'consultar']);
    expect(await orden('precio_desc', 1500)).toEqual(['dolares', 'doble', 'pesos', 'consultar']);
    // Con otra cotización cambia el lugar: a 700 son USD 1.357.
    expect(await orden('precio_asc', 700)).toEqual(['doble', 'pesos', 'dolares', 'consultar']);
    // Sin cotización no se mezclan: primero dólares, después pesos.
    expect(await orden('precio_asc', null)).toEqual(['doble', 'dolares', 'pesos', 'consultar']);
    expect(await orden('precio_desc', null)).toEqual(['dolares', 'doble', 'pesos', 'consultar']);
    // Junto con el filtro de precio (los parámetros van en otro orden).
    expect(await orden('precio_asc', 1500, { moneda: 'USD', precioMin: 1000 })).toEqual(['doble', 'dolares']);
  });

  it('muestra primero el precio de la operación buscada, en la tarjeta y en el mapa', async () => {
    const doble = async (f: FiltrosPortal) => (await buscar({ ubicacion: zonaMixta, ...f })).filas.find((t) => t.id === ids.doble)!.operaciones.map((o) => o.operacion);
    expect(await doble({ operacion: 'alquiler' })).toEqual(['alquiler', 'venta']);
    expect(await doble({ operacion: 'venta' })).toEqual(['venta', 'alquiler']);
    expect(await doble({})).toEqual(['venta', 'alquiler']);
    const r = await visitante().pedir(mapaRuta.GET as never, `/api/v1/portal/propiedades/mapa${aQuery({ ubicacion: zonaMixta, operacion: 'alquiler' })}`, { metodo: 'GET' });
    expect(r.datos.features.find((x: { properties: { id: number } }) => x.properties.id === ids.doble).properties.precio).toBe('USD 1.200 /mes');
  });

  it('el mapa devuelve GeoJSON sin las de ubicación oculta, con el punto público', async () => {
    const r = await visitante().pedir(mapaRuta.GET as never, `/api/v1/portal/propiedades/mapa${aQuery({ ubicacion: zona })}`, { metodo: 'GET' });
    expect(r.estado).toBe(200);
    expect(r.datos.type).toBe('FeatureCollection');
    const f = r.datos.features as { geometry: { coordinates: [number, number] }; properties: { id: number; precio: string } }[];
    expect(f.map((x) => x.properties.id).sort()).toEqual([ids.barato, ids.caro, ids.reservada].sort());
    const caro = f.find((x) => x.properties.id === ids.caro)!;
    expect(caro.properties.precio).toBe('USD 300.000');
    // [lon, lat], y la exacta queda donde está; la aproximada se corre.
    const [lon, lat] = caro.geometry.coordinates;
    expect(lat).toBeLessThan(-34);
    expect(lon).toBeLessThan(-58);
  });

  it('el autocompletar solo ofrece ubicaciones con propiedades publicadas', async () => {
    const r = await visitante().pedir(ubicRuta.GET as never, `/api/v1/portal/ubicaciones?q=Zonaprueba${marca}`, { metodo: 'GET' });
    expect(r.estado).toBe(200);
    const u = r.datos.ubicaciones as { id: number; cantidad: number }[];
    expect(u.find((x) => x.id === zona)?.cantidad).toBe(4);
    expect(u.find((x) => x.id === subzona)?.cantidad).toBe(3);
  });
});

describe('ficha pública', () => {
  it('trae lo publicado, con migas y punto; la oculta no tiene punto; la no publicada no existe', async () => {
    const codigo = (id: number) => `P-${String(id).padStart(4, '0')}`;
    const f = await ficha(codigo(ids.caro!));
    expect(f).not.toBeNull();
    expect(f!.operaciones.map((o) => o.operacion)).toEqual(['venta', 'alquiler']);
    expect(f!.amenities.length).toBe(amen.length);
    expect(f!.migas.map((m) => m.id).slice(-2)).toEqual([zona, subzona]);
    expect(f!.punto).not.toBeNull();
    expect(JSON.stringify(f)).not.toMatch(/Calle Secreta/);
    expect((await ficha(codigo(ids.casa!)))!.punto).toBeNull();
    expect(await ficha(codigo(ids.borrador!))).toBeNull();
    const sitemap = await publicadas();
    expect(sitemap.some((p) => p.codigo === codigo(ids.caro!))).toBe(true);
    expect(sitemap.some((p) => p.codigo === codigo(ids.borrador!))).toBe(false);
  });
});

describe('eventos del portal', () => {
  it('registra una vista por visitante y día, sin datos personales; 404 si no está publicada', async () => {
    const nav = visitante();
    const enviar = (propiedadId: number, tipo = 'vista_ficha') => nav.pedir(eventosRuta.POST as never, '/api/v1/portal/eventos', { cuerpo: { tipo, propiedadId } });
    // Dos iguales a la vez (React monta dos veces en desarrollo, doble clic): ninguna falla.
    const [x, y] = await Promise.all([enviar(ids.caro!), enviar(ids.caro!)]);
    expect([x.estado, y.estado]).toEqual([204, 204]);
    expect((await enviar(ids.caro!)).estado).toBe(204);
    expect((await enviar(ids.caro!, 'clic_whatsapp')).estado).toBe(204);
    const ev = await consulta<{ tipo: string; visitante: string }>('SELECT tipo, visitante FROM eventos_portal WHERE propiedad_id = ? ORDER BY id', [ids.caro]);
    // Una vista por día (si las dos simultáneas cruzaron la lectura, a lo sumo queda una de más).
    expect(ev.filter((e) => e.tipo === 'vista_ficha').length).toBeLessThanOrEqual(2);
    expect(ev.filter((e) => e.tipo === 'clic_whatsapp').length).toBe(1);
    expect(ev[0]!.visitante).toMatch(/^[0-9a-f]{32}$/);
    expect((await enviar(ids.borrador!)).estado).toBe(404);
    expect((await nav.pedir(eventosRuta.POST as never, '/api/v1/portal/eventos', { cuerpo: { tipo: 'otro', propiedadId: ids.caro } })).estado).toBe(400);
  });
});

describe('filtros desde la URL', () => {
  it('lee lo válido e ignora lo demás, y vuelve a la misma URL', () => {
    const f = filtrosDeQuery(new URLSearchParams('op=venta&tipo=Casa!&ubic=12&max=150000&amb=99&amen=pileta,cochera,pileta&zona=-35,-59,-34,-58&orden=raro&pagina=2&moneda=usd'));
    expect(f).toEqual({ operacion: 'venta', ubicacion: 12, precioMax: 150000, moneda: 'USD', amenities: ['pileta', 'cochera'], zona: { sur: -35, oeste: -59, norte: -34, este: -58 }, pagina: 2 });
    expect(filtrosDeQuery(new URLSearchParams(aQuery(f).slice(1)))).toEqual(f);
  });
});
