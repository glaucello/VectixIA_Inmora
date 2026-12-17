// Fase 3, bloque 2: matching explicable entre "Qué busca" (Demanda) y la cartera publicada.
// Usa localidades de Catamarca que no toca ninguna otra prueba, así los cruces no se mezclan.
import { beforeAll, describe, expect, it } from 'vitest';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as propiedadRuta from '@/app/api/v1/propiedades/[id]/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as oportunidadesRuta from '@/app/api/v1/oportunidades/route';
import * as busquedaRuta from '@/app/api/v1/oportunidades/[id]/busqueda/route';
import * as enviadasRuta from '@/app/api/v1/oportunidades/[id]/enviadas/route';
import * as coincidenciaRuta from '@/app/api/v1/oportunidades/[id]/coincidencias/[propiedadId]/route';
import { pool } from '@/server/db';
import { interesados } from '@/server/repos/matching';
import { calcularPendientes, manejadorMatching } from '@/server/servicios/matching';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let otroAgente: Sesion;
let depto: number;
let casa: number;
/** A y B comparten departamento (vecinas); C es de otro. */
let zonaA: number;
let zonaB: number;
let zonaC: number;
let nTel = 0;

const p = (id: number, extra: Record<string, string> = {}) => ({ params: { id: String(id), ...extra } });
const datos = (x: { ubicacionId: number; tipoId?: number; precio?: number; ambientes?: number }) => ({
  tipoId: x.tipoId ?? depto,
  ubicacionId: x.ubicacionId,
  titulo: `Matching ${Date.now().toString(36)}${nTel++}`,
  calle: 'Calle Matching',
  altura: '100',
  ambientes: x.ambientes ?? 3,
  operaciones: [{ operacion: 'venta', precio: x.precio ?? 100000, moneda: 'USD', periodo: 'total' }],
  amenities: [],
});

/** Propiedad publicada por el admin. Devuelve su id. */
async function publicada(x: Parameters<typeof datos>[0]): Promise<number> {
  const r = await admin.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', { cuerpo: datos(x) });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const e = await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${r.datos.id}/estado`, { cuerpo: { estado: 'activa' }, ...p(r.datos.id) });
  expect(e.estado, JSON.stringify(e.datos)).toBe(200);
  return r.datos.id as number;
}

/** Oportunidad de demanda del agente (queda como responsable). */
async function oportunidad(s: Sesion): Promise<{ oportunidadId: number; personaId: number }> {
  const t = `383${String((Date.now() % 100_000) * 100 + (nTel++ % 100)).padStart(7, '0').slice(-7)}`;
  const r = await s.nav.pedir(oportunidadesRuta.POST, '/api/v1/oportunidades', {
    cuerpo: { persona: { nombre: 'Interesada', apellido: `Matching ${nTel}`, telefono: t, email: null }, embudo: 'demanda', operacion: 'compra', canal: 'telefono' },
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return r.datos;
}

const buscar = (s: Sesion, oportunidadId: number, extra: Record<string, unknown> = {}) =>
  s.nav.pedir(busquedaRuta.PUT as never, `/api/v1/oportunidades/${oportunidadId}/busqueda`, {
    metodo: 'PUT',
    cuerpo: { operacion: 'venta', moneda: 'USD', precioMaximo: '100000', ambientesMin: 3, tipos: [depto], ubicaciones: [zonaA], comentarios: null, ...extra },
    ...p(oportunidadId),
  });

const coincidencias = (oportunidadId: number) =>
  consulta<{ propiedad_id: number; puntaje: number; estado: string; detalle: unknown; notificado_agente_en: Date | null }>(
    'SELECT c.propiedad_id, c.puntaje, c.estado, c.detalle, c.notificado_agente_en FROM coincidencias c JOIN busquedas_activas b ON b.id = c.busqueda_activa_id WHERE b.oportunidad_id = ? ORDER BY c.propiedad_id',
    [oportunidadId],
  );
const avisos = (usuarioId: number) => consulta<{ tipo: string; titulo: string; cuerpo: string; enlace: string }>("SELECT tipo, titulo, cuerpo, enlace FROM notificaciones WHERE usuario_id = ? AND tipo LIKE 'matching.%' ORDER BY id", [usuarioId]);

/** Corre los trabajos de matching encolados para la propiedad (sin tocar correos ni otros trabajos). */
async function correrMatching(propiedadId: number): Promise<string[]> {
  const t = await consulta<{ id: number; carga: unknown }>("SELECT id, carga FROM trabajos WHERE tipo = 'matching.propiedad' AND estado = 'pendiente' AND JSON_EXTRACT(carga, '$.propiedadId') = ? ORDER BY id", [propiedadId]);
  const disparadores: string[] = [];
  for (const x of t) {
    const carga = typeof x.carga === 'string' ? JSON.parse(x.carga) : x.carga;
    disparadores.push(carga.disparador);
    await manejadorMatching.ejecutar(carga, { id: x.id, intento: 1, ultimo: false });
    await consulta("UPDATE trabajos SET estado = 'hecho' WHERE id = ?", [x.id]);
  }
  return disparadores;
}

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  otroAgente = await sesionCon('agente');
  depto = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  casa = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'casa'"))[0]!.id;
  const [par] = await consulta<{ a: number; b: number; padre: number }>(
    `SELECT a.id AS a, b.id AS b, a.padre_id AS padre FROM ubicaciones a JOIN ubicaciones b ON b.padre_id = a.padre_id AND b.id > a.id
      WHERE a.tipo = 'localidad' AND a.ruta LIKE '%Catamarca%' ORDER BY a.id LIMIT 1`,
  );
  zonaA = par!.a;
  zonaB = par!.b;
  zonaC = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE tipo = 'localidad' AND ruta LIKE '%Catamarca%' AND padre_id <> ? ORDER BY id LIMIT 1", [par!.padre]))[0]!.id;
});

describe('al guardar "Qué busca"', () => {
  it('se cruza en el momento con las publicadas, explica el puntaje y no manda avisos', async () => {
    const exacta = await publicada({ ubicacionId: zonaA });
    const vecina = await publicada({ ubicacionId: zonaB, precio: 95000 });
    const lejos = await publicada({ ubicacionId: zonaC });
    const otroTipo = await publicada({ ubicacionId: zonaA, tipoId: casa });
    const cara = await publicada({ ubicacionId: zonaA, precio: 120000 });
    const o = await oportunidad(agente);
    const r = await buscar(agente, o.oportunidadId);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const c = await coincidencias(o.oportunidadId);
    const ids = c.map((x) => x.propiedad_id);
    expect(ids).toEqual(expect.arrayContaining([exacta, vecina]));
    expect(ids).not.toContain(lejos);
    expect(ids).not.toContain(otroTipo);
    expect(ids).not.toContain(cara);
    expect(c.find((x) => x.propiedad_id === exacta)!.puntaje).toBe(100);
    const v = c.find((x) => x.propiedad_id === vecina)!;
    expect(v.puntaje).toBe(82);
    const detalle = (typeof v.detalle === 'string' ? JSON.parse(v.detalle) : v.detalle) as { clave: string; resultado: string; texto: string }[];
    expect(detalle.find((x) => x.clave === 'zona')).toMatchObject({ resultado: 'parcial' });
    expect(detalle.find((x) => x.clave === 'zona')!.texto).toContain('cerca de');
    // La calculó quien estaba mirando: no van a la campana.
    expect(c.every((x) => x.notificado_agente_en !== null)).toBe(true);
    expect(await avisos(agente.id)).toHaveLength(0);

    // "Enviar propiedades" las sugiere de mayor a menor puntaje, con el puntaje.
    const sug = await agente.nav.pedir(enviadasRuta.GET as never, `/api/v1/oportunidades/${o.oportunidadId}/enviadas`, { metodo: 'GET', ...p(o.oportunidadId) });
    expect(sug.estado).toBe(200);
    const lista = sug.datos.propiedades as { id: number; puntaje: number }[];
    expect(lista[0]).toMatchObject({ id: exacta, puntaje: 100 });
    expect(lista.findIndex((x) => x.id === vecina)).toBeGreaterThan(0);

    // Cambiar la zona saca las que dejaron de coincidir (A y B son vecinas: C no).
    await buscar(agente, o.oportunidadId, { ubicaciones: [zonaC] });
    expect((await coincidencias(o.oportunidadId)).map((x) => x.propiedad_id)).toEqual([lejos]);
  });

  it('valida lo imprescindible contra la lista de amenities', async () => {
    const o = await oportunidad(agente);
    const r = await buscar(agente, o.oportunidadId, { amenities: ['no_existe'] });
    expect([r.estado, r.datos.error.codigo]).toEqual([400, 'amenity_invalido']);
    expect((await buscar(agente, o.oportunidadId, { amenities: ['apto_credito'], banosMin: 1, cocherasMin: 1, supMin: '50', expensasMax: '100' })).estado).toBe(200);
    const [b] = await consulta<{ amenities: unknown; banos_min: number; cocheras_min: number; matching_en: Date | null }>('SELECT amenities, banos_min, cocheras_min, matching_en FROM busquedas_activas WHERE oportunidad_id = ?', [o.oportunidadId]);
    expect(typeof b!.amenities === 'string' ? JSON.parse(b!.amenities) : b!.amenities).toEqual(['apto_credito']);
    expect(b).toMatchObject({ banos_min: 1, cocheras_min: 1 });
    expect(b!.matching_en).not.toBeNull();
  });
});

describe('al publicar o cambiar una propiedad', () => {
  it('avisa al responsable una sola vez, juntando sus búsquedas en un aviso', async () => {
    const [a, b] = [await oportunidad(agente), await oportunidad(agente)];
    const ajena = await oportunidad(otroAgente);
    for (const o of [a, b]) await buscar(agente, o.oportunidadId, { ubicaciones: [zonaB], precioMaximo: '300000' });
    await buscar(otroAgente, ajena.oportunidadId, { ubicaciones: [zonaB], precioMaximo: '300000' });
    const antes = { agente: (await avisos(agente.id)).length, otro: (await avisos(otroAgente.id)).length };

    const nueva = await publicada({ ubicacionId: zonaB, precio: 250000 });
    expect(await correrMatching(nueva)).toEqual(['publicacion']);
    const delAgente = (await avisos(agente.id)).slice(antes.agente);
    expect(delAgente).toHaveLength(1);
    expect(delAgente[0]!.titulo).toMatch(/coincide con \d+ búsquedas tuyas$/);
    const delOtro = (await avisos(otroAgente.id)).slice(antes.otro);
    expect(delOtro).toHaveLength(1);
    expect(delOtro[0]).toMatchObject({ tipo: 'matching.coincidencia', enlace: `/personas/${ajena.personaId}#op-${ajena.oportunidadId}` });
    expect(delOtro[0]!.titulo).toContain('coincide con lo que busca');

    // Volver a correrlo (o editar sin bajar el precio) no repite el aviso.
    await manejadorMatching.ejecutar({ propiedadId: nueva, disparador: 'recalculo', desde: new Date().toISOString() }, { id: 0, intento: 1, ultimo: false });
    expect((await avisos(agente.id)).slice(antes.agente)).toHaveLength(1);
  });

  it('si baja el precio vuelve a avisar, salvo a quien la descartó', async () => {
    const [a, b] = [await oportunidad(agente), await oportunidad(agente)];
    for (const o of [a, b]) await buscar(agente, o.oportunidadId, { ubicaciones: [zonaA], precioMaximo: '500000', ambientesMin: 4 });
    const cuerpo = datos({ ubicacionId: zonaA, precio: 505000, ambientes: 4 });
    const r = await admin.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', { cuerpo });
    const id = r.datos.id as number;
    await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${id}/estado`, { cuerpo: { estado: 'activa' }, ...p(id) });
    await correrMatching(id);
    const antes = (await avisos(agente.id)).length;

    // Una la descarta; otro agente no puede tocar la oportunidad ajena.
    const descartar = (s: Sesion, oportunidadId: number, descartada: boolean) =>
      s.nav.pedir(coincidenciaRuta.PATCH as never, `/api/v1/oportunidades/${oportunidadId}/coincidencias/${id}`, { metodo: 'PATCH', cuerpo: { descartada }, ...p(oportunidadId, { propiedadId: String(id) }) });
    expect((await descartar(otroAgente, a.oportunidadId, true)).estado).toBe(404);
    expect((await descartar(agente, a.oportunidadId, true)).estado).toBe(200);
    expect((await coincidencias(a.oportunidadId)).find((x) => x.propiedad_id === id)!.estado).toBe('descartada');

    const e = await admin.nav.pedir(propiedadRuta.PATCH as never, `/api/v1/propiedades/${id}`, { metodo: 'PATCH', cuerpo: { ...cuerpo, operaciones: [{ operacion: 'venta', precio: 480000, moneda: 'USD', periodo: 'total' }] }, ...p(id) });
    expect(e.estado, JSON.stringify(e.datos)).toBe(200);
    expect(await correrMatching(id)).toEqual(['baja_precio']);
    const nuevos = (await avisos(agente.id)).slice(antes);
    expect(nuevos).toHaveLength(1);
    expect(nuevos[0]).toMatchObject({ tipo: 'matching.baja_precio', enlace: expect.stringContaining(`#op-${b.oportunidadId}`) });
    expect(nuevos[0]!.titulo).toContain('bajó de precio');

    // Volver a mostrarla.
    expect((await descartar(agente, a.oportunidadId, false)).estado).toBe(200);
    expect((await coincidencias(a.oportunidadId)).find((x) => x.propiedad_id === id)!.estado).toBe('notificada');
  });

  it('al dejar de estar publicada deja de sugerirse; al mandarla queda como enviada', async () => {
    const o = await oportunidad(agente);
    await buscar(agente, o.oportunidadId, { ubicaciones: [zonaA], precioMaximo: '700000', ambientesMin: 5 });
    const id = await publicada({ ubicacionId: zonaA, precio: 690000, ambientes: 5 });
    await correrMatching(id);
    const sugeridas = async () =>
      ((await agente.nav.pedir(enviadasRuta.GET as never, `/api/v1/oportunidades/${o.oportunidadId}/enviadas`, { metodo: 'GET', ...p(o.oportunidadId) })).datos.propiedades as { id: number; yaEnviada: boolean }[]).map((x) => x.id);
    expect(await sugeridas()).toContain(id);
    const env = await agente.nav.pedir(enviadasRuta.POST as never, `/api/v1/oportunidades/${o.oportunidadId}/enviadas`, { cuerpo: { propiedades: [id], canal: 'enlace' }, ...p(o.oportunidadId) });
    expect(env.estado, JSON.stringify(env.datos)).toBe(201);
    expect((await coincidencias(o.oportunidadId)).find((x) => x.propiedad_id === id)!.estado).toBe('enviada');
    await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${id}/estado`, { cuerpo: { estado: 'pausada' }, ...p(id) });
    expect(await sugeridas()).not.toContain(id);
  });
});

describe('interesados y búsquedas viejas', () => {
  it('la ficha de la propiedad muestra solo los interesados que quien mira puede ver', async () => {
    const mia = await oportunidad(agente);
    const suya = await oportunidad(otroAgente);
    await buscar(agente, mia.oportunidadId, { ubicaciones: [zonaC], precioMaximo: '90000', ambientesMin: 2 });
    await buscar(otroAgente, suya.oportunidadId, { ubicaciones: [zonaC], precioMaximo: '90000', ambientesMin: 2 });
    const id = await publicada({ ubicacionId: zonaC, precio: 85000, ambientes: 2 });
    await correrMatching(id);
    const todos = await interesados(pool(), id, { tipo: 'todos' });
    expect(todos.map((x) => x.oportunidadId)).toEqual(expect.arrayContaining([mia.oportunidadId, suya.oportunidadId]));
    const propios = await interesados(pool(), id, { tipo: 'propios', usuarioId: agente.id });
    expect(propios.map((x) => x.oportunidadId)).toContain(mia.oportunidadId);
    expect(propios.map((x) => x.oportunidadId)).not.toContain(suya.oportunidadId);
  });

  it('el worker cruza las búsquedas que nunca se calcularon', async () => {
    const o = await oportunidad(agente);
    await buscar(agente, o.oportunidadId, { ubicaciones: [zonaA], precioMaximo: '100000' });
    await consulta('UPDATE busquedas_activas SET matching_en = NULL WHERE oportunidad_id = ?', [o.oportunidadId]);
    await consulta('DELETE c FROM coincidencias c JOIN busquedas_activas b ON b.id = c.busqueda_activa_id WHERE b.oportunidad_id = ?', [o.oportunidadId]);
    expect(await calcularPendientes(500)).toBeGreaterThan(0);
    const [b] = await consulta<{ matching_en: Date | null }>('SELECT matching_en FROM busquedas_activas WHERE oportunidad_id = ?', [o.oportunidadId]);
    expect(b!.matching_en).not.toBeNull();
    expect((await coincidencias(o.oportunidadId)).length).toBeGreaterThan(0);
  });
});
