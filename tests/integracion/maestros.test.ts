// Maestros (tipos, características, motivos), ubicaciones de Georef y dólar MEP.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as cotizacionesRuta from '@/app/api/v1/cotizaciones/route';
import * as actualizarRuta from '@/app/api/v1/cotizaciones/actualizar/route';
import * as manualRuta from '@/app/api/v1/cotizaciones/manual/route';
import * as maestrosRuta from '@/app/api/v1/maestros/route';
import * as amenitiesRuta from '@/app/api/v1/maestros/amenities/route';
import * as motivosRuta from '@/app/api/v1/maestros/motivos/route';
import * as tiposRuta from '@/app/api/v1/maestros/tipos/route';
import * as tipoRuta from '@/app/api/v1/maestros/tipos/[id]/route';
import * as ubicacionesRuta from '@/app/api/v1/ubicaciones/route';
import * as ubicacionRuta from '@/app/api/v1/ubicaciones/[id]/route';
import type { Ubicacion } from '@/dominio/maestros';
import { manejadorMep, programarMep } from '@/server/servicios/cotizaciones';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;

beforeAll(async () => {
  [admin, agente] = await Promise.all([sesionCon('admin'), sesionCon('agente')]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const sufijo = () => String(Date.now()).slice(-6);
const get = (s: Sesion, handler: never, url: string) => s.nav.pedir(handler, url, { metodo: 'GET' });

describe('maestros', () => {
  it('cualquiera con sesión los lee (los usan los formularios); los datos base vienen de la migración', async () => {
    const r = await get(agente, maestrosRuta.GET as never, '/api/v1/maestros');
    expect(r.estado).toBe(200);
    expect(r.datos.tipos.map((t: { clave: string }) => t.clave)).toContain('departamento');
    expect(r.datos.amenities.length).toBeGreaterThan(10);
    expect(r.datos.motivos.length).toBeGreaterThan(5);
  });

  it('alta y edición de un tipo: nombre repetido (sin importar acentos) es 409 y todo queda auditado', async () => {
    const nombre = `Quinta ${sufijo()}`;
    const datos = { nombre, orden: 200, usaAmbientes: false, activo: true };
    expect((await agente.nav.pedir(tiposRuta.POST, '/api/v1/maestros/tipos', { cuerpo: datos })).estado).toBe(403);
    const r = await admin.nav.pedir(tiposRuta.POST, '/api/v1/maestros/tipos', { cuerpo: datos });
    expect(r.estado).toBe(201);
    const [f] = await consulta<{ clave: string; slug: string }>('SELECT clave, slug FROM tipos_propiedad WHERE id = ?', [r.datos.id]);
    expect(f!.slug).toBe(`quinta-${nombre.split(' ')[1]}`);
    expect(f!.clave).toBe(`quinta_${nombre.split(' ')[1]}`);
    expect((await admin.nav.pedir(tiposRuta.POST, '/api/v1/maestros/tipos', { cuerpo: { ...datos, nombre: nombre.toUpperCase() } })).datos.error.codigo).toBe('nombre_repetido');
    expect((await admin.nav.pedir(tiposRuta.POST, '/api/v1/maestros/tipos', { cuerpo: { ...datos, nombre: 'Depártamento' } })).estado).toBe(409);
    expect((await admin.nav.pedir(tiposRuta.POST, '/api/v1/maestros/tipos', { cuerpo: { ...datos, orden: 5000 } })).estado).toBe(400);
    expect((await admin.nav.pedir(tiposRuta.POST, '/api/v1/maestros/tipos', { cuerpo: { ...datos, clave: 'x' } })).estado).toBe(400);

    const e = await admin.nav.pedir(tipoRuta.PATCH as never, `/api/v1/maestros/tipos/${r.datos.id}`, { metodo: 'PATCH', cuerpo: { ...datos, nombre: `${nombre} B`, activo: false }, params: { id: String(r.datos.id) } });
    expect(e.estado).toBe(200);
    // El slug no cambia al renombrar: las direcciones publicadas siguen andando.
    const [g] = await consulta<{ nombre: string; slug: string; activo: number }>('SELECT nombre, slug, activo FROM tipos_propiedad WHERE id = ?', [r.datos.id]);
    expect(g).toEqual({ nombre: `${nombre} B`, slug: f!.slug, activo: 0 });
    const aud = await consulta<{ accion: string }>("SELECT accion FROM auditoria WHERE entidad = 'tipos_propiedad' AND entidad_id = ? ORDER BY id", [r.datos.id]);
    expect(aud.map((a) => a.accion)).toEqual(['maestros.tipo_creado', 'maestros.tipo_editado']);
    expect((await admin.nav.pedir(tipoRuta.PATCH as never, '/api/v1/maestros/tipos/999999', { metodo: 'PATCH', cuerpo: datos, params: { id: '999999' } })).estado).toBe(404);
  });

  it('características y motivos: el mismo nombre de motivo puede repetirse en otro uso', async () => {
    const n = sufijo();
    expect((await admin.nav.pedir(amenitiesRuta.POST, '/api/v1/maestros/amenities', { cuerpo: { nombre: `Sauna ${n}`, grupo: 'edificio', esFiltro: true, orden: 50, activo: true } })).estado).toBe(201);
    expect((await admin.nav.pedir(amenitiesRuta.POST, '/api/v1/maestros/amenities', { cuerpo: { nombre: `Sauna ${n}`, grupo: 'unidad', esFiltro: false, orden: 50, activo: true } })).estado).toBe(409);
    expect((await admin.nav.pedir(amenitiesRuta.POST, '/api/v1/maestros/amenities', { cuerpo: { nombre: 'X', grupo: 'otro', esFiltro: false, orden: 1, activo: true } })).estado).toBe(400);

    const motivo = { tipo: 'cancelacion_visita', nombre: `Lluvia ${n}`, orden: 9, activo: true };
    expect((await admin.nav.pedir(motivosRuta.POST, '/api/v1/maestros/motivos', { cuerpo: motivo })).estado).toBe(201);
    expect((await admin.nav.pedir(motivosRuta.POST, '/api/v1/maestros/motivos', { cuerpo: motivo })).estado).toBe(409);
    expect((await admin.nav.pedir(motivosRuta.POST, '/api/v1/maestros/motivos', { cuerpo: { ...motivo, tipo: 'perdida_oportunidad' } })).estado).toBe(201);
  });
});

describe('ubicaciones', () => {
  const buscar = async (q: string, s = admin, todas = false) =>
    (await get(s, ubicacionesRuta.GET as never, `/api/v1/ubicaciones?q=${encodeURIComponent(q)}${todas ? '&todas=1' : ''}`)).datos.ubicaciones as Ubicacion[];
  const hijos = async (padre?: number) => (await get(admin, ubicacionesRuta.GET as never, `/api/v1/ubicaciones${padre ? `?padre=${padre}` : ''}`)).datos as { ubicaciones: Ubicacion[]; camino: Ubicacion[] };
  const crear = (cuerpo: unknown, s = admin) => s.nav.pedir(ubicacionesRuta.POST, '/api/v1/ubicaciones', { cuerpo });
  const editar = (id: number, cuerpo: unknown) => admin.nav.pedir(ubicacionRuta.PATCH as never, `/api/v1/ubicaciones/${id}`, { metodo: 'PATCH', cuerpo, params: { id: String(id) } });

  it('Georef quedó cargado con las migraciones: 24 provincias y los barrios de CABA', async () => {
    const r = await hijos();
    expect(r.ubicaciones).toHaveLength(24);
    expect(r.ubicaciones.every((p) => p.tipo === 'provincia' && p.oficial)).toBe(true);
    const palermo = (await buscar('palermo', agente))[0]!;
    expect([palermo.nombre, palermo.tipo, palermo.ruta]).toEqual(['Palermo', 'barrio', 'Palermo, CABA']);
    expect(palermo.lat).toBeLessThan(-34);
    // Sin acentos y sin mayúsculas también encuentra.
    expect((await buscar('cordoba')).some((u) => u.nombre === 'Córdoba' && u.tipo === 'provincia')).toBe(true);
    expect(await buscar('a')).toEqual([]);
    const caba = r.ubicaciones.find((p) => p.ruta === 'CABA')!;
    const comunas = await hijos(caba.id);
    expect(comunas.camino.map((c) => c.ruta)).toEqual(['CABA']);
    expect(comunas.ubicaciones.every((c) => c.tipo === 'partido')).toBe(true);
  });

  it('agregar barrio y sub-barrio; al renombrar se rehace la ruta de toda la rama', async () => {
    const pilar = (await buscar('Pilar')).find((u) => u.tipo === 'partido' && u.ruta === 'Pilar, Buenos Aires')!;
    expect(pilar).toBeDefined();
    const n = sufijo();
    expect((await crear({ padreId: pilar.id, tipo: 'barrio', nombre: `Los Robles ${n}` }, agente)).estado).toBe(403);
    const barrio = await crear({ padreId: pilar.id, tipo: 'barrio', nombre: `Los Robles ${n}` });
    expect(barrio.estado).toBe(201);
    expect((await crear({ padreId: pilar.id, tipo: 'barrio', nombre: `los robles ${n}` })).datos.error.codigo).toBe('nombre_repetido');
    const sub = await crear({ padreId: barrio.datos.id, tipo: 'sub_barrio', nombre: 'Lote Norte' });
    expect(sub.estado).toBe(201);
    // Debajo de una provincia o de un sub-barrio no se agrega nada; un barrio no lleva localidades.
    const prov = (await hijos()).ubicaciones[0]!;
    expect((await crear({ padreId: prov.id, tipo: 'localidad', nombre: 'X' })).datos.error.codigo).toBe('tipo_no_permitido');
    expect((await crear({ padreId: sub.datos.id, tipo: 'sub_barrio', nombre: 'X' })).datos.error.codigo).toBe('tipo_no_permitido');
    expect((await crear({ padreId: barrio.datos.id, tipo: 'localidad', nombre: 'X' })).datos.error.codigo).toBe('tipo_no_permitido');
    expect((await crear({ padreId: pilar.id, tipo: 'provincia', nombre: 'X' })).estado).toBe(400);
    expect((await crear({ padreId: pilar.id, tipo: 'barrio', nombre: 'X', lat: 10, lon: -58 })).estado).toBe(400);

    let [s] = await consulta<{ ruta: string; lat: number | null }>('SELECT ruta, ST_Latitude(centro) AS lat FROM ubicaciones WHERE id = ?', [sub.datos.id]);
    expect(s!.ruta).toBe(`Lote Norte, Los Robles ${n}, Pilar, Buenos Aires`);
    // Sin coordenadas propias toma el centro del padre.
    expect(Number(s!.lat)).toBeCloseTo(pilar.lat!, 5);

    expect((await editar(barrio.datos.id, { nombre: `Los Robles II ${n}`, activa: true })).estado).toBe(200);
    [s] = await consulta<{ ruta: string; lat: number | null }>('SELECT ruta FROM ubicaciones WHERE id = ?', [sub.datos.id]);
    expect(s!.ruta).toBe(`Lote Norte, Los Robles II ${n}, Pilar, Buenos Aires`);
    const [b] = await consulta<{ slug: string }>('SELECT slug FROM ubicaciones WHERE id = ?', [barrio.datos.id]);
    expect(b!.slug).toBe(`los-robles-${n}`);

    // Desactivada: no se ofrece en los formularios, pero el admin la sigue viendo.
    expect((await editar(barrio.datos.id, { nombre: `Los Robles II ${n}`, activa: false })).estado).toBe(200);
    expect((await buscar(`Robles II ${n}`)).some((u) => u.id === barrio.datos.id)).toBe(false);
    expect((await buscar(`Robles II ${n}`, admin, true)).some((u) => u.id === barrio.datos.id)).toBe(true);
    expect((await buscar(`Robles II ${n}`, agente, true)).some((u) => u.id === barrio.datos.id)).toBe(false);
  });
});

describe('dólar MEP', () => {
  const json = (x: unknown, estado = 200) => new Response(JSON.stringify(x), { status: estado, headers: { 'content-type': 'application/json' } });
  const historico = [
    { casa: 'bolsa', compra: 1500, venta: 1510.5, fecha: '2026-11-30' },
    { casa: 'bolsa', compra: 1600, venta: 1620.25, fecha: '2026-12-01' },
    { casa: 'bolsa', compra: 1640, venta: 1650, fecha: '2026-12-02' },
  ];
  /** Simula las fuentes: cada una responde lo que diga el mapa (o falla). */
  const fuentes = (r: { dolarapi?: unknown; argentinadatos?: unknown; criptoya?: unknown }) => {
    const pedidos: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      pedidos.push(url);
      const k = url.includes('dolarapi') ? 'dolarapi' : url.includes('argentinadatos') ? 'argentinadatos' : 'criptoya';
      const v = r[k];
      if (v === undefined) return json({ error: 'caído' }, 503);
      return json(v);
    });
    return pedidos;
  };
  const resumen = async () => (await get(agente, cotizacionesRuta.GET as never, '/api/v1/cotizaciones')).datos;

  it('la primera vez carga el histórico; si DolarAPI falla usa ArgentinaDatos', async () => {
    expect((await resumen()).vigente).toBeNull();
    const pedidos = fuentes({ argentinadatos: historico });
    const r = await admin.nav.pedir(actualizarRuta.POST, '/api/v1/cotizaciones/actualizar');
    expect(r.estado).toBe(200);
    expect(r.datos.historico).toBe(3);
    expect(r.datos.lectura).toEqual({ tasa: 1650, fecha: '2026-12-02', fuente: 'argentinadatos' });
    expect(r.datos.errores[0]).toMatch(/^DolarAPI: respondió 503/);
    expect(pedidos.every((u) => u.startsWith('https://'))).toBe(true);
    const v = (await resumen()).vigente;
    expect([v.tasa, v.fecha, v.fuente, v.automatico]).toEqual([1650, '2026-12-02', 'argentinadatos', true]);

    // La segunda vez ya no pide el histórico; DolarAPI responde y reemplaza la del mismo día.
    const p2 = fuentes({ dolarapi: { compra: 1640, venta: 1655.4, fechaActualizacion: '2026-12-02T21:00:00Z' } });
    const r2 = await admin.nav.pedir(actualizarRuta.POST, '/api/v1/cotizaciones/actualizar');
    expect([r2.datos.historico, r2.datos.lectura.fuente]).toEqual([0, 'dolarapi']);
    expect(p2).toHaveLength(1);
    const [n] = await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM tipos_cambio WHERE vigente_desde = '2026-12-02'");
    expect(Number(n!.n)).toBe(1);
    expect((await resumen()).vigente.tasa).toBe(1655.4);
  });

  it('la corrección manual manda sobre la automática del mismo día y se puede quitar', async () => {
    const manual = { fecha: '2026-12-02', tasa: 1700.5 };
    expect((await agente.nav.pedir(manualRuta.POST, '/api/v1/cotizaciones/manual', { cuerpo: manual })).estado).toBe(403);
    expect((await admin.nav.pedir(manualRuta.POST, '/api/v1/cotizaciones/manual', { cuerpo: manual })).estado).toBe(200);
    let v = (await resumen()).vigente;
    expect([v.tasa, v.automatico, v.cargadoPor]).toEqual([1700.5, false, expect.stringContaining('Persona Prueba')]);
    expect((await admin.nav.pedir(manualRuta.POST, '/api/v1/cotizaciones/manual', { cuerpo: { fecha: '2099-01-01', tasa: 1 } })).datos.error.codigo).toBe('fecha_futura');
    expect((await admin.nav.pedir(manualRuta.POST, '/api/v1/cotizaciones/manual', { cuerpo: { fecha: '2026-12-02', tasa: 0 } })).estado).toBe(400);
    expect((await admin.nav.pedir(manualRuta.POST, '/api/v1/cotizaciones/manual', { cuerpo: { fecha: '2026-13-45', tasa: 1 } })).estado).toBe(400);

    const quitar = (f: string) => admin.nav.pedir(manualRuta.DELETE, `/api/v1/cotizaciones/manual?fecha=${f}`, { metodo: 'DELETE' });
    expect((await quitar('2026-12-02')).estado).toBe(200);
    expect((await quitar('2026-12-02')).estado).toBe(404);
    v = (await resumen()).vigente;
    expect([v.tasa, v.automatico]).toEqual([1655.4, true]);
    const aud = await consulta<{ accion: string }>("SELECT accion FROM auditoria WHERE accion LIKE 'cotizaciones.%' ORDER BY id");
    expect(aud.map((a) => a.accion)).toEqual(['cotizaciones.actualizada', 'cotizaciones.actualizada', 'cotizaciones.manual', 'cotizaciones.manual_quitada']);
  });

  it('si fallan las tres fuentes: 502, rige la última y, en el último intento, se avisa a quien edita maestros', async () => {
    fuentes({ dolarapi: { venta: 'n/d' }, criptoya: '<html>' });
    const r = await admin.nav.pedir(actualizarRuta.POST, '/api/v1/cotizaciones/actualizar');
    expect(r.estado).toBe(502);
    expect(r.datos.error.mensaje).toMatch(/DolarAPI: .*ArgentinaDatos: .*CriptoYa: /);
    expect((await resumen()).vigente.tasa).toBe(1655.4);

    const avisos = async () => Number((await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM notificaciones WHERE tipo = 'cotizacion.sin_datos'"))[0]!.n);
    await expect(manejadorMep.ejecutar({}, { id: 1, intento: 1, ultimo: false })).rejects.toThrow(/ninguna fuente/);
    expect(await avisos()).toBe(0);
    await expect(manejadorMep.ejecutar({}, { id: 1, intento: 4, ultimo: true })).rejects.toThrow();
    const [a] = await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM notificaciones WHERE tipo = 'cotizacion.sin_datos' AND usuario_id = ?", [admin.id]);
    expect(Number(a!.n)).toBe(1);
    const [g] = await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM notificaciones WHERE tipo = 'cotizacion.sin_datos' AND usuario_id = ?", [agente.id]);
    expect(Number(g!.n)).toBe(0);
  });

  it('el worker encola una actualización por día hábil, después de las 18:30', async () => {
    const trabajos = async () => (await consulta<{ clave: string }>("SELECT clave FROM trabajos WHERE tipo = 'cotizacion.mep' ORDER BY id")).map((t) => t.clave);
    const antes = await trabajos();
    expect(await programarMep(new Date('2026-12-12T22:00:00Z'))).toBe(false); // sábado
    expect(await programarMep(new Date('2026-12-14T20:00:00Z'))).toBe(false); // lunes 17:00
    expect(await programarMep(new Date('2026-12-14T21:35:00Z'))).toBe(true); // lunes 18:35
    expect(await programarMep(new Date('2026-12-14T22:35:00Z'))).toBe(true); // mismo día: no se duplica
    expect(await trabajos()).toEqual([...antes, 'mep-2026-12-14']);
  });
});
