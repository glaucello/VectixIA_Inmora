// Agenda de visitas y propiedades enviadas (bloque 7): conflictos de horario, alcance, enlace del
// interesado, reprogramación, devolución, recordatorio del worker y selección con reacciones.
import { beforeAll, describe, expect, it } from 'vitest';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as portalConsultas from '@/app/api/v1/portal/consultas/route';
import * as visitasRuta from '@/app/api/v1/visitas/route';
import * as visitaRuta from '@/app/api/v1/visitas/[id]/route';
import * as respuestaRuta from '@/app/api/v1/portal/visitas/[token]/route';
import * as enviadasRuta from '@/app/api/v1/oportunidades/[id]/enviadas/route';
import * as seleccionRuta from '@/app/api/v1/portal/selecciones/[token]/route';
import { fechaAr, horaAr, sumarDias } from '@/dominio/agenda';
import { pool } from '@/server/db';
import { enviadasDe } from '@/server/repos/agenda';
import { abrir } from '@/server/servicios/enviadas';
import { recordarVisitas, verPorEnlace } from '@/server/servicios/visitas';
import { consulta, Navegador, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let otroAgente: Sesion;
let publicada: { id: number; codigo: string };
let borrador: number;
let motivoId: number;

const marca = Date.now().toString(36);
let nTel = 0;
const tel = () => `221${String((Date.now() % 1_000_000) * 10 + (nTel++ % 10)).padStart(7, '0').slice(-7)}`;
let nIp = 0;
const ip = () => `10.${(Date.now() >> 16) % 250}.${(Date.now() >> 8) % 250}.${(nIp++ % 250) + 1}`;
const p = (id: number) => ({ params: { id: String(id) } });
const t = (token: string) => ({ params: { token } });
/** Un día a futuro distinto por prueba (lejos de la ventana del recordatorio). */
let nDia = 3;
const otroDia = () => sumarDias(fechaAr(new Date()), nDia++);

/** Persona nueva por el portal, con correo y teléfono: queda con una oportunidad de demanda del agente. */
async function interesado() {
  const telefono = tel();
  const r = await new Navegador().pedir(portalConsultas.POST, '/api/v1/portal/consultas', {
    cuerpo: { tipo: 'consulta', aceptaPolitica: true, aceptaComunicaciones: false, propiedadId: publicada.id, nombre: 'Clara', apellido: 'Visita', telefono, email: `clara.${marca}.${nTel}@ejemplo.com` },
    cabeceras: { 'x-forwarded-for': ip() },
  });
  if (r.estado !== 202) throw new Error(JSON.stringify(r.datos));
  const pe = (await consulta<{ id: number }>('SELECT id FROM personas WHERE telefono_e164 = ?', [`+54${telefono}`]))[0]!;
  const op = (await consulta<{ id: number }>('SELECT id FROM oportunidades WHERE persona_id = ?', [pe.id]))[0]!;
  return { personaId: pe.id, oportunidadId: op.id };
}

const agendar = (s: Sesion, cuerpo: Record<string, unknown>) => s.nav.pedir(visitasRuta.POST, '/api/v1/visitas', { cuerpo: { duracionMin: 45, ...cuerpo } });
const actuar = (s: Sesion, id: number, cuerpo: Record<string, unknown>) => s.nav.pedir(visitaRuta.PATCH as never, `/api/v1/visitas/${id}`, { metodo: 'PATCH', cuerpo, ...p(id) });
const visita = async (id: number) =>
  (await consulta<{ estado: string; inicio: Date; agente_id: number; recordatorio_enviado_en: Date | null; interes: number | null; token_hash: string | null }>('SELECT * FROM visitas WHERE id = ?', [id]))[0]!;
const etapa = async (oportunidadId: number) => (await consulta<{ clave: string }>('SELECT et.clave FROM oportunidades o JOIN etapas_embudo et ON et.id = o.etapa_id WHERE o.id = ?', [oportunidadId]))[0]!.clave;

/** El enlace que salió en el último correo de esa plantilla para esa entidad (lo lee del trabajo encolado). */
async function enlaceDelCorreo(plantilla: string, entidad: string, entidadId: number): Promise<string> {
  const c = (await consulta<{ id: number }>('SELECT id FROM correos_enviados WHERE plantilla = ? AND entidad = ? AND entidad_id = ? ORDER BY id DESC LIMIT 1', [plantilla, entidad, entidadId]))[0];
  if (!c) throw new Error(`No salió el correo ${plantilla}`);
  const tr = (await consulta<{ carga: unknown }>("SELECT carga FROM trabajos WHERE tipo = 'correo.enviar' AND JSON_EXTRACT(carga, '$.correoId') = ?", [c.id]))[0]!;
  const carga = (typeof tr.carga === 'string' ? JSON.parse(tr.carga) : tr.carga) as { variables: { enlace: string } };
  return carga.variables.enlace.split('/').pop()!;
}

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  otroAgente = await sesionCon('agente');
  const palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  const tipo = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  motivoId = (await consulta<{ id: number }>("SELECT id FROM motivos WHERE tipo = 'cancelacion_visita' ORDER BY orden LIMIT 1"))[0]!.id;
  const crear = async () => {
    const r = await agente.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', {
      cuerpo: { tipoId: tipo, ubicacionId: palermo, titulo: `Depto Agenda ${marca}`, calle: 'Calle Agenda', altura: '742', amenities: [], operaciones: [{ operacion: 'venta', precio: 120000, moneda: 'USD', periodo: 'total' }] },
    });
    if (r.estado !== 201) throw new Error(JSON.stringify(r.datos));
    return r.datos as { id: number; codigo: string };
  };
  publicada = await crear();
  const e = await admin.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${publicada.id}/estado`, { cuerpo: { estado: 'activa' }, ...p(publicada.id) });
  if (e.estado !== 200) throw new Error(JSON.stringify(e.datos));
  publicada.codigo = (await consulta<{ codigo: string }>('SELECT codigo FROM propiedades WHERE id = ?', [publicada.id]))[0]!.codigo;
  borrador = (await crear()).id;
});

describe('agendar visitas', () => {
  it('crea la visita sin confirmar, pide confirmación por correo, cuenta como contacto y avanza la etapa', async () => {
    const i = await interesado();
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '10:00' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.correo).toBe(true);
    const v = await visita(r.datos.id);
    expect(v).toMatchObject({ estado: 'solicitada', agente_id: agente.id });
    expect(v.token_hash).toHaveLength(64);
    const o = (await consulta<{ primer_contacto_en: Date | null }>('SELECT primer_contacto_en FROM oportunidades WHERE id = ?', [i.oportunidadId]))[0]!;
    expect(o.primer_contacto_en).not.toBeNull();
    expect(await etapa(i.oportunidadId)).toBe('visita_programada');
    expect(await consulta("SELECT id FROM interacciones WHERE persona_id = ? AND tipo = 'visita'", [i.personaId])).toHaveLength(1);
  });

  it('no deja superponer dos visitas del mismo agente; una que empieza justo al terminar la otra, sí', async () => {
    const i = await interesado();
    const dia = otroDia();
    expect((await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: dia, hora: '15:00', avisar: false })).estado).toBe(201);
    const choque = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: dia, hora: '15:30', avisar: false });
    expect(choque.estado).toBe(409);
    expect(choque.datos.error.mensaje).toContain('15:00 a 15:45');
    expect((await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: dia, hora: '15:45', avisar: false })).estado).toBe(201);
    // Otra persona del equipo a la misma hora: sin problema (el admin la agenda para ella).
    expect((await agendar(admin, { personaId: i.personaId, propiedadId: publicada.id, fecha: dia, hora: '15:30', agenteId: otroAgente.id, avisar: false })).estado).toBe(201);
  });

  it('valida: a futuro, propiedad disponible, la oportunidad de esa persona y agendar para otro pide permiso', async () => {
    const i = await interesado();
    const otra = await interesado();
    const ayer = sumarDias(fechaAr(new Date()), -1);
    expect((await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: ayer, hora: '10:00' })).estado).toBe(400);
    expect((await agendar(agente, { personaId: i.personaId, propiedadId: 999_999_999, fecha: otroDia(), hora: '10:00' })).estado).toBe(400);
    expect((await agendar(agente, { personaId: i.personaId, oportunidadId: otra.oportunidadId, propiedadId: publicada.id, fecha: otroDia(), hora: '10:00' })).estado).toBe(400);
    expect((await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '10:00', agenteId: otroAgente.id })).estado).toBe(403);
    expect((await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '25:00' })).estado).toBe(400);
  });

  it('alcance: otro agente no ve la visita (404) ni la agenda en su semana', async () => {
    const i = await interesado();
    const dia = otroDia();
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: dia, hora: '11:00', avisar: false });
    expect((await actuar(otroAgente, r.datos.id, { accion: 'confirmar' })).estado).toBe(404);
    const semana = await otroAgente.nav.pedir(visitasRuta.GET, `/api/v1/visitas?desde=${dia}`, { metodo: 'GET' });
    expect(semana.datos.visitas.map((v: { id: number }) => v.id)).not.toContain(r.datos.id);
    const mia = await agente.nav.pedir(visitasRuta.GET, `/api/v1/visitas?desde=${dia}`, { metodo: 'GET' });
    expect(mia.datos.visitas.find((v: { id: number }) => v.id === r.datos.id)).toMatchObject({ estado: 'solicitada', puede: { gestionar: true } });
    const todos = await admin.nav.pedir(visitasRuta.GET, `/api/v1/visitas?desde=${dia}&agente=${agente.id}`, { metodo: 'GET' });
    expect(todos.datos.visitas.map((v: { id: number }) => v.id)).toContain(r.datos.id);
  });
});

describe('enlace del interesado', () => {
  it('confirma desde el correo, ve la dirección recién confirmada, y después puede cancelar', async () => {
    const i = await interesado();
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '12:00' });
    const token = await enlaceDelCorreo('visitas.confirmar', 'visita', r.datos.id);
    const antes = await verPorEnlace(token);
    expect(antes).toMatchObject({ estado: 'solicitada', direccion: null, puedeResponder: true, propiedad: { codigo: publicada.codigo } });
    const nav = new Navegador();
    const c = await nav.pedir(respuestaRuta.POST as never, `/api/v1/portal/visitas/${token}`, { cuerpo: { accion: 'confirmar' }, ...t(token) });
    expect(c.estado, JSON.stringify(c.datos)).toBe(200);
    expect(c.datos).toMatchObject({ estado: 'confirmada', direccion: 'Calle Agenda 742' });
    expect((await visita(r.datos.id)).estado).toBe('confirmada');
    expect((await consulta("SELECT id FROM notificaciones WHERE usuario_id = ? AND tipo = 'agenda.confirmar'", [agente.id])).length).toBeGreaterThan(0);
    const x = await nav.pedir(respuestaRuta.POST as never, `/api/v1/portal/visitas/${token}`, { cuerpo: { accion: 'cancelar' }, ...t(token) });
    expect(x.datos.estado).toBe('cancelada');
    expect((await consulta<{ cancelada_por: string }>('SELECT cancelada_por FROM visitas WHERE id = ?', [r.datos.id]))[0]!.cancelada_por).toBe('interesado');
    // Cancelada, el enlace deja de servir.
    expect((await nav.pedir(respuestaRuta.POST as never, `/api/v1/portal/visitas/${token}`, { cuerpo: { accion: 'confirmar' }, ...t(token) })).estado).toBe(404);
  });

  it('un enlace inventado o mal formado da 404', async () => {
    const nav = new Navegador();
    const falso = 'A'.repeat(43);
    expect((await nav.pedir(respuestaRuta.POST as never, `/api/v1/portal/visitas/${falso}`, { cuerpo: { accion: 'confirmar' }, ...t(falso) })).estado).toBe(404);
    expect((await nav.pedir(respuestaRuta.POST as never, '/api/v1/portal/visitas/corto', { cuerpo: { accion: 'confirmar' }, ...t('corto') })).estado).toBe(404);
    expect(await verPorEnlace(falso)).toBeNull();
  });

  it('reprogramar vuelve a pedir confirmación con un enlace nuevo; el viejo deja de servir', async () => {
    const i = await interesado();
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '16:00' });
    const viejo = await enlaceDelCorreo('visitas.confirmar', 'visita', r.datos.id);
    expect((await actuar(agente, r.datos.id, { accion: 'confirmar' })).estado).toBe(200);
    const nuevoDia = otroDia();
    const rp = await actuar(agente, r.datos.id, { accion: 'reprogramar', fecha: nuevoDia, hora: '17:30', duracionMin: 60 });
    expect(rp.estado, JSON.stringify(rp.datos)).toBe(200);
    const v = await visita(r.datos.id);
    expect(v.estado).toBe('solicitada');
    expect(fechaAr(new Date(v.inicio))).toBe(nuevoDia);
    expect(horaAr(new Date(v.inicio))).toBe('17:30');
    const nuevo = await enlaceDelCorreo('visitas.confirmar', 'visita', r.datos.id);
    expect(nuevo).not.toBe(viejo);
    expect(await verPorEnlace(viejo)).toBeNull();
    expect(await verPorEnlace(nuevo)).not.toBeNull();
  });
});

describe('cancelar y devolución', () => {
  it('cancelar pide un motivo de la lista y avisa al interesado', async () => {
    const i = await interesado();
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '09:00' });
    const otroMotivo = (await consulta<{ id: number }>("SELECT id FROM motivos WHERE tipo = 'perdida_oportunidad' LIMIT 1"))[0]!.id;
    expect((await actuar(agente, r.datos.id, { accion: 'cancelar', motivoId: otroMotivo })).estado).toBe(400);
    const c = await actuar(agente, r.datos.id, { accion: 'cancelar', motivoId, nota: 'Se enfermó' });
    expect(c.estado).toBe(200);
    expect(c.datos.correo).toBe(true);
    expect(await consulta("SELECT id FROM correos_enviados WHERE plantilla = 'visitas.cancelada' AND entidad_id = ?", [r.datos.id])).toHaveLength(1);
    expect((await actuar(agente, r.datos.id, { accion: 'confirmar' })).estado).toBe(409);
  });

  it('la devolución se carga cuando la visita empezó; realizada pide el interés y avanza la etapa', async () => {
    const i = await interesado();
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '18:00', confirmada: true });
    expect((await visita(r.datos.id)).estado).toBe('confirmada');
    const resultado = { accion: 'resultado', estado: 'realizada', interes: 4, notaInterna: 'Le gustó el balcón', devolucion: 'Le pareció luminoso; duda por el precio.' };
    expect((await actuar(agente, r.datos.id, resultado)).estado).toBe(409);
    await consulta('UPDATE visitas SET inicio = UTC_TIMESTAMP(3) - INTERVAL 2 HOUR, fin = UTC_TIMESTAMP(3) - INTERVAL 1 HOUR WHERE id = ?', [r.datos.id]);
    expect((await actuar(agente, r.datos.id, { ...resultado, interes: null })).estado).toBe(400);
    expect((await actuar(agente, r.datos.id, resultado)).estado).toBe(200);
    expect(await visita(r.datos.id)).toMatchObject({ estado: 'realizada', interes: 4 });
    expect(await etapa(i.oportunidadId)).toBe('visita_realizada');
    expect((await actuar(agente, r.datos.id, resultado)).estado).toBe(409);
  });

  it('"no vino" no pide interés', async () => {
    const i = await interesado();
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: otroDia(), hora: '19:00', avisar: false });
    await consulta('UPDATE visitas SET inicio = UTC_TIMESTAMP(3) - INTERVAL 3 HOUR, fin = UTC_TIMESTAMP(3) - INTERVAL 2 HOUR WHERE id = ?', [r.datos.id]);
    expect((await actuar(agente, r.datos.id, { accion: 'resultado', estado: 'ausente' })).estado).toBe(200);
    expect(await visita(r.datos.id)).toMatchObject({ estado: 'ausente', interes: null });
  });
});

describe('recordatorio del worker', () => {
  it('recuerda una sola vez las visitas de las próximas 24 horas, con el mismo enlace del primer correo', async () => {
    const i = await interesado();
    const cuando = new Date(Date.now() + 20 * 3_600_000);
    const r = await agendar(agente, { personaId: i.personaId, propiedadId: publicada.id, fecha: fechaAr(cuando), hora: horaAr(cuando) });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const primero = await enlaceDelCorreo('visitas.confirmar', 'visita', r.datos.id);
    expect(await recordarVisitas()).toBeGreaterThanOrEqual(1);
    expect((await visita(r.datos.id)).recordatorio_enviado_en).not.toBeNull();
    expect(await enlaceDelCorreo('visitas.recordatorio', 'visita', r.datos.id)).toBe(primero);
    await recordarVisitas();
    expect(await consulta("SELECT id FROM correos_enviados WHERE plantilla = 'visitas.recordatorio' AND entidad_id = ?", [r.datos.id])).toHaveLength(1);
  });
});

describe('propiedades enviadas', () => {
  it('sugiere las publicadas (no los borradores) y manda la selección por correo', async () => {
    const i = await interesado();
    const sug = await agente.nav.pedir(enviadasRuta.GET as never, `/api/v1/oportunidades/${i.oportunidadId}/enviadas?q=${publicada.codigo}`, { metodo: 'GET', ...p(i.oportunidadId) });
    expect(sug.estado).toBe(200);
    const ids = sug.datos.propiedades.map((c: { id: number }) => c.id);
    expect(ids).toContain(publicada.id);
    expect(ids).not.toContain(borrador);
    expect((await agente.nav.pedir(enviadasRuta.POST as never, `/api/v1/oportunidades/${i.oportunidadId}/enviadas`, { cuerpo: { propiedades: [borrador], canal: 'email' }, ...p(i.oportunidadId) })).estado).toBe(400);
    const r = await agente.nav.pedir(enviadasRuta.POST as never, `/api/v1/oportunidades/${i.oportunidadId}/enviadas`, { cuerpo: { propiedades: [publicada.id], canal: 'email', mensaje: 'Mirá esta' }, ...p(i.oportunidadId) });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos).toMatchObject({ correo: true, cantidad: 1, whatsapp: null });
    expect(r.datos.enlace).toMatch(/\/seleccion\/[A-Za-z0-9_-]{43}$/);
    const envio = (await consulta<{ reaccion: string; seleccion_id: number }>('SELECT reaccion, seleccion_id FROM propiedades_enviadas WHERE oportunidad_id = ?', [i.oportunidadId]))[0]!;
    expect(envio.reaccion).toBe('sin_respuesta');
    expect(await enlaceDelCorreo('enviadas.seleccion', 'seleccion', envio.seleccion_id)).toBe(r.datos.enlace.split('/').pop());
  });

  it('por WhatsApp devuelve el enlace de wa.me con el mensaje armado', async () => {
    const i = await interesado();
    const r = await agente.nav.pedir(enviadasRuta.POST as never, `/api/v1/oportunidades/${i.oportunidadId}/enviadas`, { cuerpo: { propiedades: [publicada.id], canal: 'whatsapp' }, ...p(i.oportunidadId) });
    expect(r.estado).toBe(201);
    expect(r.datos.whatsapp).toMatch(/^https:\/\/wa\.me\/549221\d{7}\?text=/);
    expect(decodeURIComponent(r.datos.whatsapp)).toContain(r.datos.enlace);
  });

  it('el interesado abre la selección y marca que quiere visitar: queda en la ficha y avisa', async () => {
    const i = await interesado();
    const r = await agente.nav.pedir(enviadasRuta.POST as never, `/api/v1/oportunidades/${i.oportunidadId}/enviadas`, { cuerpo: { propiedades: [publicada.id], canal: 'enlace' }, ...p(i.oportunidadId) });
    const token = r.datos.enlace.split('/').pop() as string;
    const s = await abrir(token);
    expect(s).toMatchObject({ nombre: 'Clara', propiedades: [{ id: publicada.id, reaccion: 'sin_respuesta' }] });
    expect((await consulta<{ vista_en: Date | null }>('SELECT vista_en FROM selecciones WHERE oportunidad_id = ?', [i.oportunidadId]))[0]!.vista_en).not.toBeNull();
    const nav = new Navegador();
    const x = await nav.pedir(seleccionRuta.POST as never, `/api/v1/portal/selecciones/${token}`, { cuerpo: { propiedadId: publicada.id, reaccion: 'pidio_visita' }, ...t(token) });
    expect(x.estado, JSON.stringify(x.datos)).toBe(200);
    await nav.pedir(seleccionRuta.POST as never, `/api/v1/portal/selecciones/${token}`, { cuerpo: { propiedadId: publicada.id, reaccion: 'pidio_visita' }, ...t(token) });
    expect(await consulta("SELECT id FROM interacciones WHERE oportunidad_id = ? AND tipo = 'propiedad_enviada' AND direccion = 'entrante'", [i.oportunidadId])).toHaveLength(1);
    expect((await consulta("SELECT id FROM notificaciones WHERE usuario_id = ? AND tipo = 'enviadas.reaccion'", [agente.id])).length).toBeGreaterThan(0);
    expect((await nav.pedir(seleccionRuta.POST as never, `/api/v1/portal/selecciones/${token}`, { cuerpo: { propiedadId: borrador, reaccion: 'me_interesa' }, ...t(token) })).estado).toBe(409);
    const falso = 'B'.repeat(43);
    expect((await nav.pedir(seleccionRuta.POST as never, `/api/v1/portal/selecciones/${falso}`, { cuerpo: { propiedadId: publicada.id, reaccion: 'me_interesa' }, ...t(falso) })).estado).toBe(404);
    expect(await abrir(falso)).toBeNull();

    // Lo que muestra la ficha 360 de la oportunidad.
    const enviadas = (await enviadasDe(pool(), [i.oportunidadId])).get(i.oportunidadId)!;
    expect(enviadas[0]).toMatchObject({ reaccion: 'pidio_visita', canal: 'enlace', propiedad: { codigo: publicada.codigo } });
    expect(enviadas[0]!.vistaEn).not.toBeNull();
  });

  it('otro agente no puede mandar por una oportunidad ajena', async () => {
    const i = await interesado();
    expect((await otroAgente.nav.pedir(enviadasRuta.POST as never, `/api/v1/oportunidades/${i.oportunidadId}/enviadas`, { cuerpo: { propiedades: [publicada.id], canal: 'enlace' }, ...p(i.oportunidadId) })).estado).toBe(404);
    expect((await otroAgente.nav.pedir(enviadasRuta.GET as never, `/api/v1/oportunidades/${i.oportunidadId}/enviadas`, { metodo: 'GET', ...p(i.oportunidadId) })).estado).toBe(404);
  });
});
