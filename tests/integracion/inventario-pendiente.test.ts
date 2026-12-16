// Fase 3, bloque 1: duplicar propiedad, titulares múltiples, autorizaciones con vencimiento y avisos,
// y acciones masivas del listado.
import { beforeAll, describe, expect, it } from 'vitest';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as propiedadRuta from '@/app/api/v1/propiedades/[id]/route';
import * as ubicacionRuta from '@/app/api/v1/propiedades/[id]/ubicacion/route';
import * as duplicarRuta from '@/app/api/v1/propiedades/[id]/duplicar/route';
import * as titularesRuta from '@/app/api/v1/propiedades/[id]/titulares/route';
import * as titularRuta from '@/app/api/v1/propiedades/[id]/titulares/[personaId]/route';
import * as autorizacionesRuta from '@/app/api/v1/propiedades/[id]/autorizaciones/route';
import * as autorizacionRuta from '@/app/api/v1/propiedades/[id]/autorizaciones/[autId]/route';
import * as pdfRuta from '@/app/api/v1/propiedades/[id]/autorizaciones/[autId]/pdf/route';
import * as masivoRuta from '@/app/api/v1/propiedades/masivo/route';
import * as personasRuta from '@/app/api/v1/personas/route';
import { avisarVencimientos } from '@/server/servicios/autorizaciones';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let otroAgente: Sesion;
let administracion: Sesion;
let palermo: number;
let tipo: number;

const datos = (extra: Record<string, unknown> = {}) => ({
  tipoId: tipo,
  ubicacionId: palermo,
  titulo: 'Departamento de prueba',
  calle: `Calle Inventario ${Date.now().toString(36)}`,
  altura: '100',
  piso: '3',
  depto: 'A',
  ambientes: 3,
  operaciones: [{ operacion: 'venta', precio: 150000, moneda: 'USD', periodo: 'total' }],
  amenities: [],
  ...extra,
});
const p = (id: number, extra: Record<string, string> = {}) => ({ params: { id: String(id), ...extra } });
const crear = async (s: Sesion, extra: Record<string, unknown> = {}) => {
  const r = await s.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', { cuerpo: datos(extra) });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return r.datos.id as number;
};
const persona = async (s: Sesion, nombre: string) => {
  const r = await s.nav.pedir(personasRuta.POST, '/api/v1/personas', { cuerpo: { nombre, email: `${nombre.toLowerCase()}.${Date.now()}${Math.random().toString(36).slice(2, 6)}@ejemplo.com` } });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return r.datos.id as number;
};
const titulares = async (id: number) =>
  consulta<{ persona_id: number; porcentaje: string | null; principal: number }>('SELECT persona_id, porcentaje, principal FROM propiedad_titulares WHERE propiedad_id = ? ORDER BY persona_id', [id]);
/** AAAA-MM-DD a n días de hoy (Argentina). */
const enDias = (n: number) => {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
  return new Date(Date.parse(`${hoy}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
};

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  otroAgente = await sesionCon('agente');
  administracion = await sesionCon('administracion');
  palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  tipo = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
});

describe('titulares', () => {
  it('suma titulares: el primero queda principal, los porcentajes no pasan de 100 y no se repiten', async () => {
    const id = await crear(admin);
    const [ana, beto, caro] = [await persona(admin, 'Ana'), await persona(admin, 'Beto'), await persona(admin, 'Caro')];
    const sumar = (personaId: number, porcentaje: number | null, principal = false) => admin.nav.pedir(titularesRuta.POST as never, `/api/v1/propiedades/${id}/titulares`, { cuerpo: { personaId, porcentaje, principal }, ...p(id) });
    expect((await sumar(ana, 50)).estado).toBe(201);
    expect((await sumar(beto, 50)).estado).toBe(201);
    expect((await titulares(id)).map((t) => t.principal)).toEqual([1, 0]);
    const excedido = await sumar(caro, 10);
    expect([excedido.estado, excedido.datos.error.codigo]).toEqual([400, 'porcentaje_excedido']);
    expect((await sumar(ana, null)).datos.error.codigo).toBe('titular_repetido');
    // Caro sin porcentaje y como principal: pasa a ser la única principal.
    expect((await sumar(caro, null, true)).estado).toBe(201);
    expect((await titulares(id)).map((t) => [t.persona_id, t.principal])).toEqual([
      [ana, 0],
      [beto, 0],
      [caro, 1],
    ]);
    // Editar: el porcentaje no puede llevar la suma arriba de 100.
    const editar = (personaId: number, cuerpo: object) => admin.nav.pedir(titularRuta.PATCH as never, `/api/v1/propiedades/${id}/titulares/${personaId}`, { metodo: 'PATCH', cuerpo, ...p(id, { personaId: String(personaId) }) });
    expect((await editar(beto, { porcentaje: 60 })).datos.error.codigo).toBe('porcentaje_excedido');
    expect((await editar(beto, { porcentaje: 25, principal: true })).estado).toBe(200);
    expect((await titulares(id)).find((t) => t.principal)!.persona_id).toBe(beto);
    // Quitar al principal: otro toma su lugar.
    const quitar = await admin.nav.pedir(titularRuta.DELETE as never, `/api/v1/propiedades/${id}/titulares/${beto}`, { metodo: 'DELETE', ...p(id, { personaId: String(beto) }) });
    expect(quitar.estado).toBe(200);
    const quedan = await titulares(id);
    expect(quedan.map((t) => t.persona_id)).toEqual([ana, caro]);
    expect(quedan.filter((t) => t.principal)).toHaveLength(1);
  });

  it('un agente no edita titulares de la propiedad de otro ni suma personas que no ve', async () => {
    const ajena = await crear(otroAgente);
    const mia = await crear(agente);
    const suya = await persona(otroAgente, 'Dora');
    const deAjena = await agente.nav.pedir(titularesRuta.POST as never, `/api/v1/propiedades/${ajena}/titulares`, { cuerpo: { personaId: await persona(agente, 'Eva') }, ...p(ajena) });
    expect(deAjena.estado).toBe(404);
    const personaAjena = await agente.nav.pedir(titularesRuta.POST as never, `/api/v1/propiedades/${mia}/titulares`, { cuerpo: { personaId: suya }, ...p(mia) });
    expect(personaAjena.estado).toBe(404);
  });
});

describe('duplicar', () => {
  it('crea un borrador con datos, precio, punto del mapa y titulares, sin fotos ni historial', async () => {
    const id = await crear(admin);
    const ana = await persona(admin, 'Ana');
    await admin.nav.pedir(titularesRuta.POST as never, `/api/v1/propiedades/${id}/titulares`, { cuerpo: { personaId: ana, porcentaje: 100 }, ...p(id) });
    const pin = await admin.nav.pedir(ubicacionRuta.PUT as never, `/api/v1/propiedades/${id}/ubicacion`, { metodo: 'PUT', cuerpo: { lat: -34.58, lon: -58.42 }, ...p(id) });
    expect(pin.estado, JSON.stringify(pin.datos)).toBe(200);
    const r = await admin.nav.pedir(duplicarRuta.POST as never, `/api/v1/propiedades/${id}/duplicar`, p(id));
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const copia = r.datos.id as number;
    expect(copia).not.toBe(id);
    const [o, c] = await consulta<{ id: number; codigo: string; estado: string; titulo: string; piso: string; lat: string; coordenadas_confirmadas: number }>(
      'SELECT id, codigo, estado, titulo, piso, ST_Latitude(coordenadas) lat, coordenadas_confirmadas FROM propiedades WHERE id IN (?, ?) ORDER BY id',
      [id, copia],
    );
    expect(c).toMatchObject({ estado: 'borrador', titulo: 'Departamento de prueba (copia)', piso: '3', coordenadas_confirmadas: 1 });
    expect(Number(c!.lat)).toBeCloseTo(-34.58, 4);
    expect(c!.codigo).not.toBe(o!.codigo);
    const precio = await consulta<{ precio: string }>('SELECT precio FROM propiedad_operaciones WHERE propiedad_id = ?', [copia]);
    expect(Number(precio[0]!.precio)).toBe(150000);
    expect((await titulares(copia)).map((t) => [t.persona_id, Number(t.porcentaje), t.principal])).toEqual([[ana, 100, 1]]);
    const audit = await consulta<{ accion: string }>("SELECT accion FROM auditoria WHERE entidad = 'propiedades' AND entidad_id = ? AND accion = 'propiedades.duplicada'", [copia]);
    expect(audit).toHaveLength(1);
  });

  it('el agente duplica lo suyo y queda como captador; lo ajeno no lo ve', async () => {
    const mia = await crear(agente);
    const r = await agente.nav.pedir(duplicarRuta.POST as never, `/api/v1/propiedades/${mia}/duplicar`, p(mia));
    expect(r.estado).toBe(201);
    const [c] = await consulta<{ captador_id: number }>('SELECT captador_id FROM propiedades WHERE id = ?', [r.datos.id]);
    expect(c!.captador_id).toBe(agente.id);
    const ajena = await crear(otroAgente);
    expect((await agente.nav.pedir(duplicarRuta.POST as never, `/api/v1/propiedades/${ajena}/duplicar`, p(ajena))).estado).toBe(404);
    expect((await administracion.nav.pedir(duplicarRuta.POST as never, `/api/v1/propiedades/${mia}/duplicar`, p(mia))).estado).toBe(403);
  });
});

describe('autorizaciones', () => {
  const nueva = (s: Sesion, id: number, cuerpo: object) => s.nav.pedir(autorizacionesRuta.POST as never, `/api/v1/propiedades/${id}/autorizaciones`, { cuerpo, ...p(id) });
  const accion = (s: Sesion, id: number, autId: number, cuerpo: object) =>
    s.nav.pedir(autorizacionRuta.POST as never, `/api/v1/propiedades/${id}/autorizaciones/${autId}`, { cuerpo, ...p(id, { autId: String(autId) }) });
  const aut = (id: number) => consulta<{ estado: string; desde: string; hasta: string; ultimo_aviso_dias: number | null; archivo: string | null }>(
    "SELECT estado, DATE_FORMAT(desde, '%Y-%m-%d') desde, DATE_FORMAT(hasta, '%Y-%m-%d') hasta, ultimo_aviso_dias, archivo FROM autorizaciones WHERE id = ?",
    [id],
  ).then((r) => r[0]!);
  const base = (extra: object = {}) => ({ operacion: 'venta', exclusiva: true, desde: enDias(-10), hasta: enDias(170), honorariosPct: 3, ...extra });

  it('valida fechas y moneda, y no deja dos vigentes superpuestas para la misma operación', async () => {
    const id = await crear(admin);
    expect((await nueva(admin, id, base({ hasta: enDias(-20) }))).estado).toBe(400);
    expect((await nueva(admin, id, base({ honorariosMonto: 1000, honorariosMoneda: null }))).estado).toBe(400);
    const a = await nueva(admin, id, base());
    expect(a.estado, JSON.stringify(a.datos)).toBe(201);
    const otra = await nueva(admin, id, base({ desde: enDias(100), hasta: enDias(300) }));
    expect([otra.estado, otra.datos.error.codigo]).toEqual([409, 'superpuesta']);
    // Otra operación sí puede.
    expect((await nueva(admin, id, base({ operacion: 'alquiler' }))).estado).toBe(201);
  });

  it('renovar crea la siguiente desde el día posterior; revocar deja de avisar', async () => {
    const id = await crear(admin);
    const a = (await nueva(admin, id, base({ hasta: enDias(20) }))).datos.id as number;
    const corta = await accion(admin, id, a, { accion: 'renovar', datos: { hasta: enDias(20) } });
    expect(corta.estado).toBe(400);
    const r = await accion(admin, id, a, { accion: 'renovar', datos: { hasta: enDias(200), honorariosPct: 4 } });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect((await aut(a)).estado).toBe('renovada');
    expect(await aut(r.datos.id)).toMatchObject({ estado: 'vigente', desde: enDias(21), hasta: enDias(200) });
    expect((await accion(admin, id, a, { accion: 'revocar' })).datos.error.codigo).toBe('no_vigente');
    expect((await accion(admin, id, r.datos.id, { accion: 'revocar' })).estado).toBe(200);
    expect((await aut(r.datos.id)).estado).toBe('revocada');
  });

  it('el PDF firmado es documentación privada: solo PDF, y administración no lo ve', async () => {
    const id = await crear(agente);
    const a = (await nueva(agente, id, base())).datos.id as number;
    const subir = (s: Sesion, contenido: string) => {
      const f = new FormData();
      f.append('archivo', new Blob([contenido], { type: 'application/pdf' }), 'autorizacion.pdf');
      return s.nav.pedir(pdfRuta.POST as never, `/api/v1/propiedades/${id}/autorizaciones/${a}/pdf`, { formulario: f, ...p(id, { autId: String(a) }) });
    };
    expect((await subir(agente, 'no soy un pdf')).datos.error.codigo).toBe('no_es_pdf');
    expect((await subir(agente, '%PDF-1.4 firmado')).estado).toBe(201);
    const primero = (await aut(a)).archivo;
    expect((await subir(agente, '%PDF-1.4 firmado de nuevo')).estado).toBe(201);
    expect((await aut(a)).archivo).not.toBe(primero);
    const leer = (s: Sesion) => s.nav.pedir(pdfRuta.GET as never, `/api/v1/propiedades/${id}/autorizaciones/${a}/pdf`, { metodo: 'GET', ...p(id, { autId: String(a) }) });
    const propio = await leer(agente);
    expect(propio.estado).toBe(200);
    expect(propio.res.headers.get('content-type')).toBe('application/pdf');
    expect((await leer(administracion)).estado).toBe(403);
    expect((await leer(otroAgente)).estado).toBe(404);
  });

  it('el worker avisa una vez por tramo (30, 15, 5), crea la tarea en el primero y vence las pasadas', async () => {
    const id = await crear(agente);
    const a = (await nueva(agente, id, base({ hasta: enDias(25) }))).datos.id as number;
    const vieja = (await nueva(agente, id, base({ operacion: 'alquiler', desde: enDias(-90), hasta: enDias(-1) }))).datos.id as number;
    expect((await aut(vieja)).estado).toBe('vencida'); // cargada ya vencida
    await consulta("UPDATE autorizaciones SET estado = 'vigente' WHERE id = ?", [vieja]);
    const avisos = () => consulta<{ tipo: string; titulo: string }>("SELECT tipo, titulo FROM notificaciones WHERE usuario_id = ? AND tipo LIKE 'autorizacion%' ORDER BY id", [agente.id]);

    await avisarVencimientos();
    expect(await aut(a)).toMatchObject({ estado: 'vigente', ultimo_aviso_dias: 30 });
    expect((await aut(vieja)).estado).toBe('vencida');
    expect((await avisos()).map((n) => n.tipo).sort()).toEqual(['autorizacion_por_vencer', 'autorizacion_vencida']);
    const tareas = await consulta<{ titulo: string; responsable_id: number }>("SELECT titulo, responsable_id FROM tareas WHERE propiedad_id = ? AND origen = 'autorizacion'", [id]);
    expect(tareas).toHaveLength(1);
    expect(tareas[0]!.responsable_id).toBe(agente.id);

    // Sin cambios, no se repite.
    await avisarVencimientos();
    expect(await avisos()).toHaveLength(2);
    // Faltan 4 días: salta directo al tramo de 5 (un aviso, sin tarea nueva).
    await consulta('UPDATE autorizaciones SET hasta = ? WHERE id = ?', [enDias(4), a]);
    await avisarVencimientos();
    expect((await aut(a)).ultimo_aviso_dias).toBe(5);
    expect((await avisos()).at(-1)!.titulo).toContain('vence en 4 días');
    expect(await consulta("SELECT id FROM tareas WHERE propiedad_id = ? AND origen = 'autorizacion'", [id])).toHaveLength(1);
    // Corregir la fecha reinicia los avisos.
    const corr = await accion(agente, id, a, { accion: 'corregir', datos: base({ hasta: enDias(300) }) });
    expect(corr.estado, JSON.stringify(corr.datos)).toBe(200);
    expect((await aut(a)).ultimo_aviso_dias).toBeNull();
  });
});

describe('acciones masivas', () => {
  const masivo = (s: Sesion, ids: number[], cambio: object) => s.nav.pedir(masivoRuta.POST, '/api/v1/propiedades/masivo', { cuerpo: { ids, cambio } });
  const estados = async (ids: number[]) => (await consulta<{ id: number; estado: string; responsable_id: number | null }>(`SELECT id, estado, responsable_id FROM propiedades WHERE id IN (${ids.join(',')}) ORDER BY id`));

  it('cambia el estado de varias y reporta las que no pueden, sin frenar a las demás', async () => {
    const [a, b, c] = [await crear(admin), await crear(admin), await crear(admin)];
    await consulta("UPDATE propiedades SET estado = 'vendida' WHERE id = ?", [c]);
    const r = await masivo(admin, [a, b, c], { accion: 'estado', estado: 'pendiente_revision' });
    expect(r.estado).toBe(200);
    expect(r.datos.hechas).toBe(2);
    expect(r.datos.errores).toHaveLength(1);
    expect(r.datos.errores[0]).toMatchObject({ id: c });
    expect((await estados([a, b, c])).map((x) => x.estado)).toEqual(['pendiente_revision', 'pendiente_revision', 'vendida']);
    // La baja pide motivo, igual que de a una.
    const sinMotivo = await masivo(admin, [a], { accion: 'estado', estado: 'baja' });
    expect(sinMotivo.datos.errores[0].mensaje).toContain('motivo');
    const historial = await consulta('SELECT id FROM propiedad_estados_historial WHERE propiedad_id = ? AND estado_nuevo = ?', [a, 'pendiente_revision']);
    expect(historial).toHaveLength(1);
  });

  it('el agente solo cambia lo suyo y no publica sin permiso', async () => {
    const mia = await crear(agente);
    const ajena = await crear(otroAgente);
    const r = await masivo(agente, [mia, ajena], { accion: 'estado', estado: 'activa' });
    expect(r.datos.hechas).toBe(0);
    expect(r.datos.errores.map((e: { id: number }) => e.id).sort()).toEqual([mia, ajena].sort());
    const ok = await masivo(agente, [mia, ajena], { accion: 'estado', estado: 'pendiente_revision' });
    expect(ok.datos.hechas).toBe(1);
    expect(ok.datos.errores[0]).toMatchObject({ id: ajena, mensaje: 'No la encontramos o no la podés ver.' });
  });

  it('asigna o quita el responsable; el agente solo puede quedar él', async () => {
    const [a, b] = [await crear(admin), await crear(admin)];
    expect((await masivo(admin, [a, b], { accion: 'responsable', responsableId: agente.id })).datos.hechas).toBe(2);
    expect((await estados([a, b])).map((x) => x.responsable_id)).toEqual([agente.id, agente.id]);
    expect((await masivo(admin, [a], { accion: 'responsable', responsableId: administracion.id })).datos.errores[0].mensaje).toContain('equipo');
    expect((await masivo(admin, [a, b], { accion: 'responsable', responsableId: null })).datos.hechas).toBe(2);
    const mia = await crear(agente);
    expect((await masivo(agente, [mia], { accion: 'responsable', responsableId: otroAgente.id })).datos.errores[0].mensaje).toContain('Solo podés');
    expect((await masivo(agente, [mia], { accion: 'responsable', responsableId: agente.id })).datos.hechas).toBe(1);
  });

  it('no acepta más de una página por vez', async () => {
    const r = await masivo(admin, Array.from({ length: 51 }, (_, i) => i + 1), { accion: 'responsable', responsableId: null });
    expect(r.estado).toBe(400);
  });
});

it('la ruta de la propiedad sigue respondiendo (sin romper la edición)', async () => {
  const id = await crear(admin);
  const r = await admin.nav.pedir(propiedadRuta.GET as never, `/api/v1/propiedades/${id}`, { metodo: 'GET', ...p(id) });
  expect(r.estado).toBe(200);
});
