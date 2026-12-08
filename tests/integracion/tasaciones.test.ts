// Tasación con ACM (bloque 8): agendar desde la captación crea la propiedad en borrador, conflictos
// con la agenda del tasador, reglas de etapa, comparables, valores, informe PDF y alcance.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as oportunidadesRuta from '@/app/api/v1/oportunidades/route';
import * as etapaRuta from '@/app/api/v1/oportunidades/[id]/etapa/route';
import * as tasacionOpRuta from '@/app/api/v1/oportunidades/[id]/tasacion/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as tasacionesRuta from '@/app/api/v1/tasaciones/route';
import * as tasacionRuta from '@/app/api/v1/tasaciones/[id]/route';
import * as comparablesRuta from '@/app/api/v1/tasaciones/[id]/comparables/route';
import * as comparableRuta from '@/app/api/v1/tasaciones/[id]/comparables/[cid]/route';
import * as informeRuta from '@/app/api/v1/tasaciones/[id]/informe/route';
import * as visitasRuta from '@/app/api/v1/visitas/route';
import { fechaAr, sumarDias } from '@/dominio/agenda';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let tasador: Sesion;
let tipo: number;
let palermo: number;
let comparableCartera: { id: number; codigo: string };

const marca = Date.now().toString(36);
let nTel = 0;
const tel = () => `11${String((Date.now() % 1_000_000) * 10 + (nTel++ % 10)).padStart(8, '0').slice(-8)}`;
const p = (id: number) => ({ params: { id: String(id) } });
let nDia = 4;
const otroDia = () => sumarDias(fechaAr(new Date()), nDia++);

const etapa = async (oportunidadId: number) => (await consulta<{ clave: string }>('SELECT et.clave FROM oportunidades o JOIN etapas_embudo et ON et.id = o.etapa_id WHERE o.id = ?', [oportunidadId]))[0]!.clave;

/** Un propietario nuevo con una oportunidad de captación del agente, sin propiedad. */
async function captacion(s: Sesion = agente): Promise<{ oportunidadId: number; personaId: number }> {
  const r = await s.nav.pedir(oportunidadesRuta.POST, '/api/v1/oportunidades', {
    cuerpo: { persona: { nombre: 'Rosa', apellido: `Dueña ${marca}`, email: null, telefono: tel() }, embudo: 'captacion', operacion: 'venta', canal: 'telefono', mensaje: 'Quiere vender' },
  });
  if (r.estado !== 201) throw new Error(JSON.stringify(r.datos));
  return { oportunidadId: r.datos.oportunidadId, personaId: r.datos.personaId };
}

const propiedadNueva = { tipoId: 0, ubicacionId: 0, calle: 'Gorriti', altura: '4500', piso: '3', depto: 'B', supCubierta: 70, ambientes: 3 };
const agendar = (s: Sesion, oportunidadId: number, cuerpo: Record<string, unknown>) =>
  s.nav.pedir(tasacionOpRuta.POST as never, `/api/v1/oportunidades/${oportunidadId}/tasacion`, {
    cuerpo: { operacion: 'venta', hora: '11:00', duracionMin: 60, moneda: 'USD', ...cuerpo },
    ...p(oportunidadId),
  });
const actuar = (s: Sesion, id: number, cuerpo: Record<string, unknown>) => s.nav.pedir(tasacionRuta.PATCH as never, `/api/v1/tasaciones/${id}`, { metodo: 'PATCH', cuerpo, ...p(id) });
const comparable = (s: Sesion, id: number, cuerpo: Record<string, unknown>) => s.nav.pedir(comparablesRuta.POST as never, `/api/v1/tasaciones/${id}/comparables`, { cuerpo, ...p(id) });

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  tasador = await sesionCon('tasador');
  palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  tipo = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  propiedadNueva.tipoId = tipo;
  propiedadNueva.ubicacionId = palermo;
  // Un departamento activo de la cartera, en la misma zona, para usar de comparable.
  const r = await admin.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', {
    cuerpo: { tipoId: tipo, ubicacionId: palermo, titulo: `Depto comparable ${marca}`, calle: 'Calle Privada', altura: '100', supCubierta: 80, amenities: [], operaciones: [{ operacion: 'venta', precio: 200000, moneda: 'USD', periodo: 'total' }] },
  });
  if (r.estado !== 201) throw new Error(JSON.stringify(r.datos));
  comparableCartera = r.datos;
  const e = await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${r.datos.id}/estado`, { cuerpo: { estado: 'activa' }, ...p(r.datos.id) });
  if (e.estado !== 200) throw new Error(JSON.stringify(e.datos));
});

describe('agendar la tasación', () => {
  it('crea la propiedad en borrador a nombre del captador, la liga a la oportunidad y avanza la etapa', async () => {
    const c = await captacion();
    const r = await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id, valorPretendido: 180000, propiedad: propiedadNueva });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.propiedad.nueva).toBe(true);
    const o = (await consulta<{ propiedad_id: number; responsable_id: number | null }>('SELECT propiedad_id, responsable_id FROM oportunidades WHERE id = ?', [c.oportunidadId]))[0]!;
    expect(o.propiedad_id).toBe(r.datos.propiedad.id);
    const prop = (await consulta<{ estado: string; captador_id: number; calle: string; sup_cubierta_m2: string }>('SELECT estado, captador_id, calle, sup_cubierta_m2 FROM propiedades WHERE id = ?', [o.propiedad_id]))[0]!;
    expect(prop).toMatchObject({ estado: 'borrador', captador_id: o.responsable_id ?? agente.id, calle: 'Gorriti' });
    const t = (await consulta<{ estado: string; tasador_id: number; sup_referencia_m2: string; valor_pretendido: string }>('SELECT * FROM tasaciones WHERE id = ?', [r.datos.id]))[0]!;
    expect(t).toMatchObject({ estado: 'agendada', tasador_id: tasador.id });
    expect(Number(t.sup_referencia_m2)).toBe(70);
    expect(await etapa(c.oportunidadId)).toBe('tasacion_agendada');
    expect(await consulta("SELECT id FROM notificaciones WHERE usuario_id = ? AND tipo = 'tasaciones.asignada'", [tasador.id])).not.toHaveLength(0);
  });

  it('valida: sin dirección, segunda tasación abierta, demanda y tasador', async () => {
    const c = await captacion();
    expect((await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id })).estado).toBe(400);
    // El agente no tasa: tiene que elegir a alguien que sí.
    const sinTasador = await agendar(agente, c.oportunidadId, { fecha: otroDia(), propiedad: propiedadNueva });
    expect(sinTasador.datos.error.codigo).toBe('tasador_requerido');
    expect((await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: agente.id, propiedad: propiedadNueva })).datos.error.codigo).toBe('tasador_invalido');
    expect((await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id, propiedad: propiedadNueva })).estado).toBe(201);
    const otra = await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id, propiedad: propiedadNueva });
    expect(otra.estado).toBe(409);
    const demanda = await agente.nav.pedir(oportunidadesRuta.POST, '/api/v1/oportunidades', {
      cuerpo: { persona: { nombre: 'Leo', apellido: 'Busca', email: null, telefono: tel() }, embudo: 'demanda', operacion: 'compra', canal: 'telefono' },
    });
    expect((await agendar(agente, demanda.datos.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id, propiedad: propiedadNueva })).datos.error.codigo).toBe('no_es_captacion');
  });

  it('el tasador no puede tener dos tasaciones ni una visita en la misma franja', async () => {
    const dia = otroDia();
    const a = await captacion();
    const b = await captacion();
    const primera = await agendar(agente, a.oportunidadId, { fecha: dia, hora: '09:00', tasadorId: tasador.id, propiedad: propiedadNueva });
    expect(primera.estado).toBe(201);
    const choque = await agendar(agente, b.oportunidadId, { fecha: dia, hora: '09:30', tasadorId: tasador.id, propiedad: propiedadNueva });
    expect(choque.estado).toBe(409);
    expect(choque.datos.error.mensaje).toContain('09:00 a 10:00');
    expect((await agendar(agente, b.oportunidadId, { fecha: dia, hora: '10:00', tasadorId: tasador.id, propiedad: propiedadNueva })).estado).toBe(201);
    // Una visita del tasador encima de la tasación también choca.
    const v = await tasador.nav.pedir(visitasRuta.POST, '/api/v1/visitas', { cuerpo: { personaId: a.personaId, propiedadId: primera.datos.propiedad.id, fecha: dia, hora: '09:15', duracionMin: 30, avisar: false } });
    expect(v.estado).toBe(409);
    expect(v.datos.error.mensaje).toContain('tasación');
    // Y la agenda de la semana la muestra.
    const ag = await tasador.nav.pedir(visitasRuta.GET as never, `/api/v1/visitas?desde=${dia}`, { metodo: 'GET' });
    expect(ag.datos.tasaciones.map((t: { id: number }) => t.id)).toContain(primera.datos.id);
  });

  it('en el tablero, "Tasación agendada" y "Tasada" piden la tasación', async () => {
    const c = await captacion();
    const etapas = await consulta<{ id: number; clave: string }>("SELECT et.id, et.clave FROM etapas_embudo et JOIN embudos e ON e.id = et.embudo_id WHERE e.clave = 'captacion'");
    const id = (k: string) => etapas.find((e) => e.clave === k)!.id;
    const mover = (etapaId: number) => agente.nav.pedir(etapaRuta.POST as never, `/api/v1/oportunidades/${c.oportunidadId}/etapa`, { cuerpo: { etapaId }, ...p(c.oportunidadId) });
    expect((await mover(id('tasacion_agendada'))).datos.error.codigo).toBe('falta_tasacion');
    expect((await mover(id('tasada'))).datos.error.codigo).toBe('faltan_valores');
    await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id, propiedad: propiedadNueva });
    expect((await mover(id('tasada'))).datos.error.codigo).toBe('faltan_valores');
  });
});

describe('ACM e informe', () => {
  let tasacionId: number;
  let oportunidadId: number;

  beforeAll(async () => {
    const c = await captacion();
    oportunidadId = c.oportunidadId;
    const r = await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id, valorPretendido: 190000, propiedad: propiedadNueva });
    tasacionId = r.datos.id;
  });

  it('el agente sin permiso de tasaciones no la ve; el tasador sí', async () => {
    expect((await agente.nav.pedir(tasacionRuta.GET as never, `/api/v1/tasaciones/${tasacionId}`, { metodo: 'GET', ...p(tasacionId) })).estado).toBe(403);
    const d = await tasador.nav.pedir(tasacionRuta.GET as never, `/api/v1/tasaciones/${tasacionId}`, { metodo: 'GET', ...p(tasacionId) });
    expect(d.estado).toBe(200);
    expect(d.datos).toMatchObject({ estado: 'agendada', direccion: 'Gorriti 4500, piso 3 depto B', supReferencia: 70 });
    const l = await tasador.nav.pedir(tasacionesRuta.GET, '/api/v1/tasaciones', { metodo: 'GET' });
    expect(l.datos.tasaciones.some((t: { id: number }) => t.id === tasacionId)).toBe(true);
  });

  it('sugiere comparables de la cartera y suma externos; sin dirección exacta de la cartera', async () => {
    const s = await tasador.nav.pedir(comparablesRuta.GET as never, `/api/v1/tasaciones/${tasacionId}/comparables`, { metodo: 'GET', ...p(tasacionId) });
    const cand = s.datos.candidatos.find((x: { propiedadId: number }) => x.propiedadId === comparableCartera.id);
    expect(cand).toMatchObject({ supCubierta: 80, precio: 200000, moneda: 'USD', yaAgregado: false });
    expect((await comparable(tasador, tasacionId, { origen: 'cartera', propiedadId: comparableCartera.id, ajustePct: -5 })).estado).toBe(201);
    expect((await comparable(tasador, tasacionId, { origen: 'cartera', propiedadId: comparableCartera.id })).estado).toBe(409);
    expect((await comparable(tasador, tasacionId, { origen: 'externo', descripcion: 'Depto 3 amb. con balcón', fuente: 'Zonaprop', direccion: 'Gorriti 4700', supCubierta: 75, precio: 165000, moneda: 'USD', esCierre: false, ajustePct: -3 })).estado).toBe(201);
    expect((await comparable(tasador, tasacionId, { origen: 'externo', descripcion: 'Depto colega', supCubierta: 68, precio: 150_000_000, moneda: 'ARS', esCierre: true })).estado).toBe(201);
    expect((await comparable(tasador, tasacionId, { origen: 'externo', descripcion: 'x', supCubierta: 68, precio: 1000, moneda: 'USD', ajustePct: 80 })).estado).toBe(400);
    const d = await tasador.nav.pedir(tasacionRuta.GET as never, `/api/v1/tasaciones/${tasacionId}`, { metodo: 'GET', ...p(tasacionId) });
    expect(d.datos.comparables).toHaveLength(3);
    const deCartera = d.datos.comparables.find((x: { propiedadId: number | null }) => x.propiedadId === comparableCartera.id);
    expect(deCartera).toMatchObject({ fuente: 'Cartera propia', direccion: 'Palermo', ajustePct: -5 });
    // Ajustar y quitar.
    const cid = d.datos.comparables.find((x: { descripcion: string }) => x.descripcion === 'Depto colega').id;
    expect((await tasador.nav.pedir(comparableRuta.PATCH as never, `/x`, { metodo: 'PATCH', cuerpo: { ajustePct: 2 }, params: { id: String(tasacionId), cid: String(cid) } })).estado).toBe(200);
    expect((await consulta<{ ajuste_pct: string }>('SELECT ajuste_pct FROM tasacion_comparables WHERE id = ?', [cid]))[0]!.ajuste_pct).toBe('2.00');
    expect((await tasador.nav.pedir(comparableRuta.DELETE as never, `/x`, { metodo: 'DELETE', params: { id: String(tasacionId), cid: '999999999' } })).estado).toBe(404);
  });

  it('valida los valores y pide el dólar si hay comparables en otra moneda', async () => {
    const base = { accion: 'valores', moneda: 'USD', supReferencia: 70, valorPretendido: 190000, conclusiones: 'Buen estado general.' };
    expect((await actuar(tasador, tasacionId, { ...base, valorMinimo: 150000, valorSugerido: 140000, valorMaximo: 170000, tipoCambio: 1200 })).estado).toBe(400);
    expect((await actuar(tasador, tasacionId, { ...base, valorMinimo: 150000, valorSugerido: null, valorMaximo: 170000, tipoCambio: 1200 })).estado).toBe(400);
    const sinDolar = await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM tipos_cambio WHERE tipo = 'mep'");
    if (Number(sinDolar[0]!.n) === 0) {
      expect((await actuar(tasador, tasacionId, { ...base, valorMinimo: 150000, valorSugerido: 160000, valorMaximo: 170000 })).datos.error.codigo).toBe('falta_dolar');
    }
    // Antes de los valores no hay informe.
    expect((await tasador.nav.pedir(informeRuta.POST as never, `/x`, { ...p(tasacionId) })).estado).toBe(409);
    const ok = await actuar(tasador, tasacionId, { ...base, valorMinimo: 150000, valorSugerido: 160000, valorMaximo: 170000, tipoCambio: 1200 });
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    expect(ok.datos).toMatchObject({ estado: 'realizada', valorSugerido: 160000, tipoCambio: 1200 });
  });

  it('genera el informe PDF, lo versiona y pasa la oportunidad a "Tasada"', async () => {
    const r = await tasador.nav.pedir(informeRuta.POST as never, `/x`, { ...p(tasacionId) });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.version).toBe(1);
    const doc = (await consulta<{ archivo: string; tamano_bytes: number; sha256: string }>("SELECT * FROM documentos_generados WHERE entidad = 'tasaciones' AND entidad_id = ?", [tasacionId]))[0]!;
    expect(existsSync(path.join(process.env.UPLOADS_DIR!, doc.archivo))).toBe(true);
    expect(doc.sha256).toHaveLength(64);
    const pdf = await tasador.nav.pedir(informeRuta.GET as never, `/x`, { metodo: 'GET', ...p(tasacionId) });
    expect(pdf.res.headers.get('content-type')).toBe('application/pdf');
    const bytes = Buffer.from(await pdf.res.arrayBuffer());
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBe(Number(doc.tamano_bytes));
    expect(await etapa(oportunidadId)).toBe('tasada');
    expect((await consulta<{ estado: string }>('SELECT estado FROM tasaciones WHERE id = ?', [tasacionId]))[0]!.estado).toBe('informada');
    expect((await tasador.nav.pedir(informeRuta.POST as never, `/x`, { ...p(tasacionId) })).datos.version).toBe(2);
    expect(await consulta("SELECT id FROM interacciones WHERE oportunidad_id = ? AND resumen LIKE 'Tasación informada%'", [oportunidadId])).toHaveLength(2);
  });

  it('una tasación informada no se cancela ni se reprograma', async () => {
    expect((await actuar(tasador, tasacionId, { accion: 'cancelar', motivo: null })).estado).toBe(409);
    expect((await actuar(tasador, tasacionId, { accion: 'reprogramar', fecha: otroDia(), hora: '12:00', duracionMin: 60 })).estado).toBe(409);
  });

  it('cancelar libera la oportunidad para agendar otra', async () => {
    const c = await captacion();
    const r = await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id, propiedad: propiedadNueva });
    expect((await actuar(tasador, r.datos.id, { accion: 'reprogramar', fecha: otroDia(), hora: '16:00', duracionMin: 45 })).estado).toBe(200);
    expect((await actuar(tasador, r.datos.id, { accion: 'cancelar', motivo: 'El dueño desistió' })).estado).toBe(200);
    // La segunda ya no pide dirección: la propiedad quedó ligada.
    const otra = await agendar(agente, c.oportunidadId, { fecha: otroDia(), tasadorId: tasador.id });
    expect(otra.estado, JSON.stringify(otra.datos)).toBe(201);
    expect(otra.datos.propiedad.nueva).toBe(false);
  });
});
