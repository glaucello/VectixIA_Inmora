// CRM (bloque 6): consultas del portal y de la API de entrada → personas sin duplicar → oportunidades,
// asignación (captador, reglas, rotativa), alcance, etapas, interacciones, tareas y SLA.
import { beforeAll, describe, expect, it } from 'vitest';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as portalConsultas from '@/app/api/v1/portal/consultas/route';
import * as oportunidadesRuta from '@/app/api/v1/oportunidades/route';
import * as oportunidadRuta from '@/app/api/v1/oportunidades/[id]/route';
import * as etapaRuta from '@/app/api/v1/oportunidades/[id]/etapa/route';
import * as responsableRuta from '@/app/api/v1/oportunidades/[id]/responsable/route';
import * as busquedaRuta from '@/app/api/v1/oportunidades/[id]/busqueda/route';
import * as personasRuta from '@/app/api/v1/personas/route';
import * as personaRuta from '@/app/api/v1/personas/[id]/route';
import * as interaccionesRuta from '@/app/api/v1/personas/[id]/interacciones/route';
import * as tareasRuta from '@/app/api/v1/tareas/route';
import * as tareaRuta from '@/app/api/v1/tareas/[id]/route';
import * as notificacionesRuta from '@/app/api/v1/notificaciones/route';
import * as leidasRuta from '@/app/api/v1/notificaciones/leidas/route';
import * as configuracionRuta from '@/app/api/v1/crm/configuracion/route';
import * as tokensRuta from '@/app/api/v1/integraciones/tokens/route';
import * as tokenRuta from '@/app/api/v1/integraciones/tokens/[id]/route';
import * as entradaConsultas from '@/app/api/v1/entrada/consultas/route';
import * as entradaInteracciones from '@/app/api/v1/entrada/interacciones/route';
import { vigilarSla } from '@/server/servicios/crm';
import { consulta, Navegador, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let otroAgente: Sesion;
let propAgente: { id: number; codigo: string };
let borrador: number;
let palermo: number;
let embudoDemanda: number;

const marca = Date.now().toString(36);
let nTel = 0;
/** Teléfono de La Plata distinto en cada llamada (sin el 15). */
const tel = () => `221${String((Date.now() % 1_000_000) * 10 + (nTel++ % 10)).padStart(7, '0').slice(-7)}`;
let nIp = 0;
const ip = () => `10.${(Date.now() >> 16) % 250}.${(Date.now() >> 8) % 250}.${(nIp++ % 250) + 1}`;
const p = (id: number) => ({ params: { id: String(id) } });

const delPortal = (cuerpo: Record<string, unknown>, desde = ip()) =>
  new Navegador().pedir(portalConsultas.POST, '/api/v1/portal/consultas', {
    cuerpo: { tipo: 'consulta', aceptaPolitica: true, aceptaComunicaciones: false, ...cuerpo },
    cabeceras: { 'x-forwarded-for': desde },
  });

const personaPorTel = async (t: string) => (await consulta<{ id: number; responsable_id: number | null }>('SELECT id, responsable_id FROM personas WHERE telefono_e164 = ?', [`+54${t}`]))[0];
const oportunidadesDe = (personaId: number) =>
  consulta<{ id: number; responsable_id: number | null; embudo: string; primer_contacto_en: Date | null; etapa: string }>(
    'SELECT o.id, o.responsable_id, e.clave AS embudo, o.primer_contacto_en, et.clave AS etapa FROM oportunidades o JOIN embudos e ON e.id = o.embudo_id JOIN etapas_embudo et ON et.id = o.etapa_id WHERE o.persona_id = ? ORDER BY o.id',
    [personaId],
  );

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  otroAgente = await sesionCon('agente');
  palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  const tipo = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  embudoDemanda = (await consulta<{ id: number }>("SELECT id FROM embudos WHERE clave = 'demanda'"))[0]!.id;
  const crear = async (s: Sesion) => {
    const r = await s.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', {
      cuerpo: { tipoId: tipo, ubicacionId: palermo, titulo: `Depto CRM ${marca}`, calle: 'Calle CRM', altura: '100', amenities: [], operaciones: [{ operacion: 'alquiler', precio: 450000, moneda: 'ARS', periodo: 'mensual' }] },
    });
    if (r.estado !== 201) throw new Error(JSON.stringify(r.datos));
    return r.datos as { id: number; codigo: string };
  };
  propAgente = await crear(agente);
  const e = await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${propAgente.id}/estado`, { cuerpo: { estado: 'activa' }, ...p(propAgente.id) });
  if (e.estado !== 200) throw new Error(JSON.stringify(e.datos));
  if (!propAgente.codigo) propAgente.codigo = (await consulta<{ codigo: string }>('SELECT codigo FROM propiedades WHERE id = ?', [propAgente.id]))[0]!.codigo;
  borrador = (await crear(agente)).id;
});

describe('formulario del portal', () => {
  it('una consulta crea la persona y la oportunidad de demanda, asignada al captador, con consentimiento y aviso', async () => {
    const t = tel();
    const r = await delPortal({ propiedadId: propAgente.id, nombre: 'Lucía', apellido: 'Pérez', telefono: `${t.slice(0, 3)} 15 ${t.slice(3)}`, email: `lucia.${marca}@ejemplo.com`, mensaje: '¿Sigue disponible?', aceptaComunicaciones: true });
    expect(r.estado, JSON.stringify(r.datos)).toBe(202);
    const pe = (await personaPorTel(t))!;
    expect(pe.responsable_id).toBe(agente.id);
    const ops = await oportunidadesDe(pe.id);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ embudo: 'demanda', responsable_id: agente.id, primer_contacto_en: null });
    const cons = await consulta<{ finalidad: string; otorgado: number }>('SELECT finalidad, otorgado FROM consentimientos WHERE persona_id = ? ORDER BY finalidad', [pe.id]);
    expect(cons.map((c) => [c.finalidad, Number(c.otorgado)])).toEqual([
      ['comunicaciones_comerciales', 1],
      ['tratamiento_datos', 1],
    ]);
    const avisos = await agente.nav.pedir(notificacionesRuta.GET, '/api/v1/notificaciones', { metodo: 'GET' });
    expect(avisos.datos.sinLeer).toBeGreaterThan(0);
    expect(avisos.datos.lista[0].enlace).toContain(`/personas/${pe.id}`);
    expect((await agente.nav.pedir(leidasRuta.POST, '/api/v1/notificaciones/leidas', { cuerpo: { ids: null } })).estado).toBe(200);
    expect((await agente.nav.pedir(notificacionesRuta.GET, '/api/v1/notificaciones', { metodo: 'GET' })).datos.sinLeer).toBe(0);
  });

  it('la misma persona escrita distinto no se duplica y su nueva consulta se suma a la oportunidad abierta', async () => {
    const t = tel();
    await delPortal({ propiedadId: propAgente.id, nombre: 'Martín', telefono: t });
    await delPortal({ tipo: 'solicitud_visita', propiedadId: propAgente.id, nombre: 'Martín G.', telefono: `+54 9 ${t.slice(0, 3)} ${t.slice(3)}`, mensaje: 'Sábado a la mañana' });
    const pe = (await personaPorTel(t))!;
    expect(await consulta('SELECT id FROM personas WHERE telefono_e164 = ?', [`+54${t}`])).toHaveLength(1);
    expect(await oportunidadesDe(pe.id)).toHaveLength(1);
    expect(await consulta('SELECT id FROM consultas WHERE persona_id = ?', [pe.id])).toHaveLength(2);
  });

  it('"Tasá tu propiedad" entra al embudo de captación', async () => {
    const t = tel();
    const r = await delPortal({ tipo: 'tasacion', nombre: 'Rosa', telefono: t, operacion: 'venta', tipoPropiedad: 'Casa', direccion: 'Calle 12 n.º 345, Villa Elisa' });
    expect(r.estado).toBe(202);
    const ops = await oportunidadesDe((await personaPorTel(t))!.id);
    expect(ops).toMatchObject([{ embudo: 'captacion' }]);
    expect(ops[0]!.responsable_id).not.toBeNull();
  });

  it('robot (campo trampa): responde igual y no guarda nada', async () => {
    const t = tel();
    const r = await delPortal({ propiedadId: propAgente.id, nombre: 'Bot', telefono: t, sitioWeb: 'http://spam.test' });
    expect(r.estado).toBe(202);
    expect(await personaPorTel(t)).toBeUndefined();
  });

  it('pide consentimiento, un contacto y una propiedad publicada', async () => {
    expect((await delPortal({ propiedadId: propAgente.id, nombre: 'Ana', telefono: tel(), aceptaPolitica: false })).estado).toBe(400);
    expect((await delPortal({ propiedadId: propAgente.id, nombre: 'Ana' })).estado).toBe(400);
    expect((await delPortal({ propiedadId: borrador, nombre: 'Ana', telefono: tel() })).estado).toBe(404);
    expect((await delPortal({ propiedadId: propAgente.id, nombre: 'Ana', telefono: '123' })).estado).toBe(400);
  });

  it('límite de 5 consultas por hora desde la misma conexión', async () => {
    const desde = ip();
    for (let i = 0; i < 5; i++) expect((await delPortal({ propiedadId: propAgente.id, nombre: `Repetida ${i}`, telefono: tel() }, desde)).estado).toBe(202);
    const r = await delPortal({ propiedadId: propAgente.id, nombre: 'Sexta', telefono: tel() }, desde);
    expect(r.estado).toBe(429);
  });
});

describe('oportunidades y ficha', () => {
  let personaId: number;
  let opId: number;

  beforeAll(async () => {
    const t = tel();
    await delPortal({ propiedadId: propAgente.id, nombre: 'Sofía', apellido: 'Ruiz', telefono: t });
    personaId = (await personaPorTel(t))!.id;
    opId = (await oportunidadesDe(personaId))[0]!.id;
  });

  it('otro agente no la ve (404) ni puede tocarla', async () => {
    const r = await otroAgente.nav.pedir(etapaRuta.POST as never, `/api/v1/oportunidades/${opId}/etapa`, { cuerpo: { etapaId: 1 }, ...p(opId) });
    expect(r.estado).toBe(404);
    const e = await otroAgente.nav.pedir(personaRuta.PATCH as never, `/api/v1/personas/${personaId}`, { metodo: 'PATCH', cuerpo: { nombre: 'X', telefono: tel() }, ...p(personaId) });
    expect(e.estado).toBe(404);
    const b = await otroAgente.nav.pedir(personasRuta.GET, '/api/v1/personas?q=Sofía', { metodo: 'GET' });
    expect(b.datos.personas.some((x: { id: number }) => x.id === personaId)).toBe(false);
  });

  it('el agente no puede reasignar (sin permiso); el admin sí', async () => {
    expect((await agente.nav.pedir(responsableRuta.POST as never, `/api/v1/oportunidades/${opId}/responsable`, { cuerpo: { responsableId: otroAgente.id }, ...p(opId) })).estado).toBe(403);
    expect((await admin.nav.pedir(responsableRuta.POST as never, `/api/v1/oportunidades/${opId}/responsable`, { cuerpo: { responsableId: agente.id }, ...p(opId) })).estado).toBe(200);
  });

  it('registrar una llamada saliente cuenta como primer contacto', async () => {
    const r = await agente.nav.pedir(interaccionesRuta.POST as never, `/api/v1/personas/${personaId}/interacciones`, {
      cuerpo: { tipo: 'llamada', direccion: 'saliente', resumen: 'Le conté requisitos', oportunidadId: opId },
      ...p(personaId),
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect((await oportunidadesDe(personaId))[0]!.primer_contacto_en).not.toBeNull();
  });

  it('mover de etapa; perdida exige el motivo', async () => {
    const etapas = await consulta<{ id: number; clave: string; resultado: string }>('SELECT id, clave, resultado FROM etapas_embudo WHERE embudo_id = ? ORDER BY orden', [embudoDemanda]);
    const segunda = etapas.find((e) => e.resultado === 'abierta' && e.clave !== etapas[0]!.clave)!;
    const perdida = etapas.find((e) => e.resultado === 'perdida')!;
    expect((await agente.nav.pedir(etapaRuta.POST as never, `/api/v1/oportunidades/${opId}/etapa`, { cuerpo: { etapaId: segunda.id }, ...p(opId) })).estado).toBe(200);
    expect((await agente.nav.pedir(etapaRuta.POST as never, `/api/v1/oportunidades/${opId}/etapa`, { cuerpo: { etapaId: perdida.id }, ...p(opId) })).estado).toBe(400);
    const motivo = (await consulta<{ id: number }>("SELECT id FROM motivos WHERE tipo = 'perdida_oportunidad' AND activo = 1 LIMIT 1"))[0]!.id;
    expect((await agente.nav.pedir(etapaRuta.POST as never, `/api/v1/oportunidades/${opId}/etapa`, { cuerpo: { etapaId: perdida.id, motivoId: motivo }, ...p(opId) })).estado).toBe(200);
    const o = (await consulta<{ cerrada_en: Date | null; motivo_perdida_id: number | null }>('SELECT cerrada_en, motivo_perdida_id FROM oportunidades WHERE id = ?', [opId]))[0]!;
    expect(o.cerrada_en).not.toBeNull();
    expect(o.motivo_perdida_id).toBe(motivo);
  });

  it('carga manual con persona nueva, edición y "qué busca"', async () => {
    const t = tel();
    const r = await agente.nav.pedir(oportunidadesRuta.POST, '/api/v1/oportunidades', {
      cuerpo: { persona: { nombre: 'Diego', apellido: 'Ríos', telefono: t, email: null }, embudo: 'demanda', operacion: 'alquiler', canal: 'telefono', mensaje: 'Busca 2 ambientes' },
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const { oportunidadId, personaId: pid } = r.datos;
    // Por teléfono ya es un contacto, y queda a nombre de quien la cargó (alcance propio).
    expect((await oportunidadesDe(pid))[0]).toMatchObject({ responsable_id: agente.id });
    expect((await oportunidadesDe(pid))[0]!.primer_contacto_en).not.toBeNull();
    const e = await agente.nav.pedir(oportunidadRuta.PATCH as never, `/api/v1/oportunidades/${oportunidadId}`, {
      metodo: 'PATCH',
      cuerpo: { titulo: null, operacion: 'alquiler', montoEstimado: '450000', moneda: 'ARS', proximaAccion: 'Mandar opciones', proximaAccionEn: new Date(Date.now() + 86_400_000).toISOString() },
      ...p(oportunidadId),
    });
    expect(e.estado, JSON.stringify(e.datos)).toBe(200);
    const b = await agente.nav.pedir(busquedaRuta.PUT as never, `/api/v1/oportunidades/${oportunidadId}/busqueda`, {
      metodo: 'PUT',
      cuerpo: { operacion: 'alquiler', moneda: 'ARS', precioMinimo: null, precioMaximo: '500000', ambientesMin: 2, dormitorios: null, comentarios: null, tipos: [], ubicaciones: [palermo] },
      ...p(oportunidadId),
    });
    expect(b.estado, JSON.stringify(b.datos)).toBe(200);
    const malo = await agente.nav.pedir(busquedaRuta.PUT as never, `/api/v1/oportunidades/${oportunidadId}/busqueda`, {
      metodo: 'PUT',
      cuerpo: { operacion: 'alquiler', moneda: 'ARS', precioMinimo: '900', precioMaximo: '100', ambientesMin: null, dormitorios: null, comentarios: null, tipos: [], ubicaciones: [] },
      ...p(oportunidadId),
    });
    expect(malo.estado).toBe(400);
    // Alta manual de la misma persona: avisa que ya existe.
    const dup = await agente.nav.pedir(personasRuta.POST, '/api/v1/personas', { cuerpo: { nombre: 'Diego', telefono: `0${t.slice(0, 3)} 15 ${t.slice(3)}` } });
    expect(dup.estado).toBe(409);
  });

  it('tareas: propias sí; para otro hace falta poder reasignar', async () => {
    const r = await agente.nav.pedir(tareasRuta.POST, '/api/v1/tareas', { cuerpo: { titulo: 'Llamar', personaId, venceEn: new Date(Date.now() + 3_600_000).toISOString() } });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect((await agente.nav.pedir(tareasRuta.POST, '/api/v1/tareas', { cuerpo: { titulo: 'Para otro', personaId, responsableId: otroAgente.id } })).estado).toBe(403);
    expect((await otroAgente.nav.pedir(tareaRuta.PATCH as never, `/api/v1/tareas/${r.datos.id}`, { metodo: 'PATCH', cuerpo: { estado: 'hecha' }, ...p(r.datos.id) })).estado).toBe(404);
    expect((await agente.nav.pedir(tareaRuta.PATCH as never, `/api/v1/tareas/${r.datos.id}`, { metodo: 'PATCH', cuerpo: { estado: 'hecha' }, ...p(r.datos.id) })).estado).toBe(200);
  });
});

describe('SLA de primera respuesta', () => {
  it('al vencer crea una sola tarea y avisa; el primer contacto la cierra', async () => {
    const t = tel();
    await delPortal({ propiedadId: propAgente.id, nombre: 'Tardía', telefono: t });
    const pe = (await personaPorTel(t))!;
    const op = (await oportunidadesDe(pe.id))[0]!;
    await consulta('UPDATE oportunidades SET creado_en = UTC_TIMESTAMP(3) - INTERVAL 3 HOUR WHERE id = ?', [op.id]);
    expect(await vigilarSla()).toBeGreaterThanOrEqual(1);
    await vigilarSla();
    const tareas = await consulta<{ id: number; estado: string; responsable_id: number }>("SELECT id, estado, responsable_id FROM tareas WHERE oportunidad_id = ? AND origen = 'sla'", [op.id]);
    expect(tareas).toHaveLength(1);
    expect(tareas[0]).toMatchObject({ estado: 'pendiente', responsable_id: agente.id });
    await agente.nav.pedir(interaccionesRuta.POST as never, `/api/v1/personas/${pe.id}/interacciones`, { cuerpo: { tipo: 'whatsapp', direccion: 'saliente', resumen: 'Hola', oportunidadId: op.id }, ...p(pe.id) });
    expect((await consulta<{ estado: string }>('SELECT estado FROM tareas WHERE id = ?', [tareas[0]!.id]))[0]!.estado).toBe('hecha');
  });
});

describe('API de entrada (n8n, Zernio)', () => {
  let token: string;
  let tokenSoloMensajes: string;
  let tokenId: number;
  const conToken = (tk: string | null, clave?: string) => ({ ...(tk ? { authorization: `Bearer ${tk}` } : {}), ...(clave ? { 'idempotency-key': clave } : {}) });

  beforeAll(async () => {
    const r = await admin.nav.pedir(tokensRuta.POST, '/api/v1/integraciones/tokens', { cuerpo: { nombre: `n8n ${marca}`, alcances: ['consultas.crear', 'interacciones.crear'], venceEnDias: 30 } });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    token = r.datos.token;
    tokenId = r.datos.datos.id;
    expect(token).toMatch(/^inm_[A-Za-z0-9_-]{43}$/);
    tokenSoloMensajes = (await admin.nav.pedir(tokensRuta.POST, '/api/v1/integraciones/tokens', { cuerpo: { nombre: `solo ${marca}`, alcances: ['interacciones.crear'] } })).datos.token;
    // El listado nunca muestra el token completo.
    const l = await admin.nav.pedir(tokensRuta.GET, '/api/v1/integraciones/tokens', { metodo: 'GET' });
    expect(JSON.stringify(l.datos)).not.toContain(token);
    expect((await agente.nav.pedir(tokensRuta.GET, '/api/v1/integraciones/tokens', { metodo: 'GET' })).estado).toBe(403);
  });

  it('sin token o con un token sin permiso: 401 y 403', async () => {
    const cuerpo = { canal: 'whatsapp', nombre: 'X', telefono: tel() };
    expect((await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo, cabeceras: conToken(null) })).estado).toBe(401);
    expect((await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo, cabeceras: conToken('inm_' + 'x'.repeat(43)) })).estado).toBe(401);
    expect((await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo, cabeceras: conToken(tokenSoloMensajes) })).estado).toBe(403);
  });

  it('consulta por WhatsApp: 201 la primera vez; reintento con la misma clave devuelve lo mismo sin duplicar', async () => {
    const t = tel();
    const cuerpo = { canal: 'whatsapp', nombre: 'Pablo', telefono: `549${t}`, mensaje: 'Hola!', propiedad_codigo: propAgente.codigo, externo_id: `wamid.${marca}.1` };
    const a = await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo, cabeceras: conToken(token, `k-${marca}-1`) });
    expect(a.estado, JSON.stringify(a.datos)).toBe(201);
    expect(a.datos).toMatchObject({ persona_nueva: true, oportunidad_nueva: true, responsable_id: agente.id });
    const b = await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo, cabeceras: conToken(token, `k-${marca}-1`) });
    expect(b.estado).toBe(201);
    expect(b.datos).toEqual(a.datos);
    expect(await consulta('SELECT id FROM consultas WHERE persona_id = ?', [a.datos.persona_id])).toHaveLength(1);
    // Otra clave, misma persona: se suma a la oportunidad abierta (200).
    const c = await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo: { ...cuerpo, externo_id: `wamid.${marca}.2` }, cabeceras: conToken(token, `k-${marca}-2`) });
    expect(c.estado).toBe(200);
    expect(c.datos.oportunidad_id).toBe(a.datos.oportunidad_id);
    // Código de propiedad inexistente.
    expect((await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo: { ...cuerpo, propiedad_codigo: 'P-99999' }, cabeceras: conToken(token) })).estado).toBe(422);
  });

  it('mensajes: se agregan a la línea de tiempo; repetidos no se duplican; saliente cumple el SLA', async () => {
    const t = tel();
    const alta = await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo: { canal: 'instagram', nombre: 'Vale', telefono: t }, cabeceras: conToken(token) });
    expect(alta.estado).toBe(201);
    const m = { tipo: 'whatsapp', direccion: 'saliente', telefono: t, resumen: 'Te paso opciones', externo_id: `wamid.${marca}.sal` };
    const a = await new Navegador().pedir(entradaInteracciones.POST, '/api/v1/entrada/interacciones', { cuerpo: m, cabeceras: conToken(tokenSoloMensajes) });
    expect(a.estado, JSON.stringify(a.datos)).toBe(201);
    const b = await new Navegador().pedir(entradaInteracciones.POST, '/api/v1/entrada/interacciones', { cuerpo: m, cabeceras: conToken(tokenSoloMensajes) });
    expect(b.datos.repetida).toBe(true);
    expect((await oportunidadesDe(alta.datos.persona_id))[0]!.primer_contacto_en).not.toBeNull();
    const nadie = await new Navegador().pedir(entradaInteracciones.POST, '/api/v1/entrada/interacciones', { cuerpo: { ...m, telefono: tel(), externo_id: null }, cabeceras: conToken(tokenSoloMensajes) });
    expect(nadie.estado).toBe(404);
  });

  it('un token revocado deja de funcionar', async () => {
    expect((await admin.nav.pedir(tokenRuta.DELETE as never, `/api/v1/integraciones/tokens/${tokenId}`, { metodo: 'DELETE', ...p(tokenId) })).estado).toBe(200);
    const r = await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo: { canal: 'whatsapp', nombre: 'X', telefono: tel() }, cabeceras: conToken(token) });
    expect(r.estado).toBe(401);
  });
});

describe('reglas de asignación', () => {
  it('una regla por canal manda las consultas de Instagram a esa persona; el agente no puede configurarlas', async () => {
    const cuerpo = { reglas: [{ embudoId: null, canal: 'instagram', operacion: null, tipoPropiedadId: null, ubicacionId: null, sucursalId: null, responsableId: otroAgente.id, activa: true }], slaMinutos: 60, slaReasignar: false, alCaptador: true };
    expect((await agente.nav.pedir(configuracionRuta.PUT, '/api/v1/crm/configuracion', { metodo: 'PUT', cuerpo })).estado).toBe(403);
    expect((await admin.nav.pedir(configuracionRuta.PUT, '/api/v1/crm/configuracion', { metodo: 'PUT', cuerpo })).estado).toBe(200);
    const r = await admin.nav.pedir(tokensRuta.POST, '/api/v1/integraciones/tokens', { cuerpo: { nombre: `reglas ${marca}`, alcances: ['consultas.crear'] } });
    const t = tel();
    const c = await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', { cuerpo: { canal: 'instagram', nombre: 'Insta', telefono: t }, cabeceras: { authorization: `Bearer ${r.datos.token}` } });
    expect(c.datos.responsable_id).toBe(otroAgente.id);
    // Con propiedad, gana el captador aunque la regla coincida.
    const d = await new Navegador().pedir(entradaConsultas.POST, '/api/v1/entrada/consultas', {
      cuerpo: { canal: 'instagram', nombre: 'Insta 2', telefono: tel(), propiedad_codigo: propAgente.codigo },
      cabeceras: { authorization: `Bearer ${r.datos.token}` },
    });
    expect(d.datos.responsable_id).toBe(agente.id);
    // Se deja la configuración como estaba.
    await admin.nav.pedir(configuracionRuta.PUT, '/api/v1/crm/configuracion', { metodo: 'PUT', cuerpo: { ...cuerpo, reglas: [] } });
  });
});
