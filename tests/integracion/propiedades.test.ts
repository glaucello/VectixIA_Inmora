// Inventario: alta, edición, alcance por rol, precios, estados y ubicación pública.
import { beforeAll, describe, expect, it } from 'vitest';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as propiedadRuta from '@/app/api/v1/propiedades/[id]/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as ubicacionRuta from '@/app/api/v1/propiedades/[id]/ubicacion/route';
import { distanciaMetros } from '@/dominio/propiedades';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let otroAgente: Sesion;
let tasador: Sesion;
let administracion: Sesion;
let palermo: number;
let departamento: number;
let balcon: number;

beforeAll(async () => {
  // De a una: crear usuarios en paralelo choca en usuario_roles.
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  otroAgente = await sesionCon('agente');
  tasador = await sesionCon('tasador');
  administracion = await sesionCon('administracion');
  palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  departamento = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  balcon = (await consulta<{ id: number }>("SELECT id FROM amenities WHERE activo = 1 ORDER BY id LIMIT 1"))[0]!.id;
});

const datos = (extra: Record<string, unknown> = {}) => ({
  tipoId: departamento,
  ubicacionId: palermo,
  titulo: null,
  calle: 'Gorriti',
  altura: '4500',
  piso: '3',
  depto: 'B',
  ambientes: 3,
  dormitorios: 2,
  banos: 1,
  supTotal: 72,
  supCubierta: 65,
  operaciones: [{ operacion: 'venta', precio: 145000, moneda: 'USD', periodo: 'total' }],
  amenities: [balcon],
  ...extra,
});
const p = (id: number) => ({ params: { id: String(id) } });
const crear = (s: Sesion, d: Record<string, unknown>) => s.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', { cuerpo: d });
const ver = (s: Sesion, id: number) => s.nav.pedir(propiedadRuta.GET as never, `/api/v1/propiedades/${id}`, { metodo: 'GET', ...p(id) });
const editar = (s: Sesion, id: number, d: Record<string, unknown>) => s.nav.pedir(propiedadRuta.PATCH as never, `/api/v1/propiedades/${id}`, { metodo: 'PATCH', cuerpo: d, ...p(id) });
const estado = (s: Sesion, id: number, d: Record<string, unknown>) => s.nav.pedir(estadoRuta.POST as never, `/api/v1/propiedades/${id}/estado`, { cuerpo: d, ...p(id) });
const listar = async (s: Sesion, q = '') => (await s.nav.pedir(propiedadesRuta.GET, `/api/v1/propiedades${q}`, { metodo: 'GET' })).datos as { filas: { id: number; codigo: string; titulo: string; estado: string }[]; total: number };

describe('alta', () => {
  it('el agente carga una propiedad a su nombre: código P-0000, borrador, historial y posición de la zona', async () => {
    const r = await crear(agente, datos());
    expect(r.estado).toBe(201);
    expect(r.datos.codigo).toBe(`P-${String(r.datos.id).padStart(4, '0')}`);
    const { propiedad: x, estados, precios, puede } = (await ver(agente, r.datos.id)).datos;
    expect([x.estado, x.captador, x.ubicacion, x.coordenadasConfirmadas]).toEqual(['borrador', expect.stringContaining('Persona Prueba'), 'Palermo, CABA', false]);
    expect(x.operaciones).toEqual([{ operacion: 'venta', precio: 145000, moneda: 'USD', precioVisible: true, periodo: 'total', publicada: true, condiciones: null }]);
    expect(x.amenities).toEqual([balcon]);
    expect(estados.map((e: { nuevo: string }) => e.nuevo)).toEqual(['borrador']);
    expect(precios).toHaveLength(1);
    expect(puede).toEqual({ editar: true, precio: false, publicar: false, baja: false });

    // Punto público aproximado: entre 150 y 300 m del exacto, y siempre el mismo.
    const [c] = await consulta<{ la: number; lo: number; pla: number; plo: number }>(
      'SELECT ST_Latitude(coordenadas) la, ST_Longitude(coordenadas) lo, ST_Latitude(coordenadas_publicas) pla, ST_Longitude(coordenadas_publicas) plo FROM propiedades WHERE id = ?',
      [r.datos.id],
    );
    const d = distanciaMetros({ lat: c!.la, lon: c!.lo }, { lat: c!.pla, lon: c!.plo });
    expect(d).toBeGreaterThanOrEqual(149);
    expect(d).toBeLessThanOrEqual(301);
  });

  it('valida: operación obligatoria y sin repetir, provincia sola, superficies, expensas y URLs', async () => {
    const error = async (extra: Record<string, unknown>) => (await crear(admin, datos(extra))).datos.error;
    expect((await error({ operaciones: [] })).campos[0].mensaje).toMatch(/al menos una operación/);
    expect((await error({ operaciones: [{ operacion: 'venta', precio: 1, moneda: 'USD', periodo: 'total' }, { operacion: 'venta', precio: 2, moneda: 'USD', periodo: 'total' }] })).codigo).toBe('validacion');
    const prov = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE tipo = 'provincia' LIMIT 1"))[0]!.id;
    expect((await error({ ubicacionId: prov })).codigo).toBe('ubicacion_amplia');
    expect((await error({ ubicacionId: 99999999 })).codigo).toBe('ubicacion_invalida');
    expect((await error({ tipoId: 9999 })).codigo).toBe('tipo_invalido');
    expect((await error({ supCubierta: 100, supTotal: 50 })).campos[0].campo).toBe('supCubierta');
    expect((await error({ expensas: 85000 })).campos[0].campo).toBe('monedaExpensas');
    expect((await error({ videoUrl: 'javascript:alert(1)' })).campos[0].campo).toBe('videoUrl');
    expect((await error({ ambientes: -1 })).codigo).toBe('validacion');
    expect((await error({ estado: 'activa' })).codigo).toBe('validacion');
    expect((await error({ captadorId: administracion.id })).codigo).toBe('captador_invalido');
  });

  it('el agente no carga a nombre de otro; el tasador sí; administración no carga', async () => {
    expect((await crear(agente, datos({ captadorId: otroAgente.id }))).datos.error.codigo).toBe('captador_ajeno');
    const r = await crear(tasador, datos({ captadorId: otroAgente.id }));
    expect(r.estado).toBe(201);
    expect((await crear(administracion, datos())).estado).toBe(403);
  });
});

describe('alcance', () => {
  it('cada agente ve solo las suyas; administración ve todas sin poder editar', async () => {
    const mia = (await crear(agente, datos({ titulo: `Alcance ${Date.now()}` }))).datos;
    expect((await listar(agente)).filas.some((f) => f.id === mia.id)).toBe(true);
    expect((await listar(otroAgente)).filas.some((f) => f.id === mia.id)).toBe(false);
    expect((await ver(otroAgente, mia.id)).estado).toBe(404);
    expect((await editar(otroAgente, mia.id, datos())).estado).toBe(404);
    expect((await ver(administracion, mia.id)).estado).toBe(200);
    expect((await editar(administracion, mia.id, datos())).estado).toBe(403);
    // Si lo nombran responsable, la ve.
    expect((await editar(admin, mia.id, datos({ responsableId: otroAgente.id }))).estado).toBe(200);
    expect((await ver(otroAgente, mia.id)).estado).toBe(200);
  });

  it('búsqueda por código, calle o barrio; filtros por estado y operación', async () => {
    const r = (await crear(admin, datos({ calle: 'Thames', altura: '1200', operaciones: [{ operacion: 'alquiler', precio: 650000, moneda: 'ARS', periodo: 'mensual' }] }))).datos;
    const buscar = async (q: string) => (await listar(admin, q)).filas.map((f) => f.id);
    expect(await buscar(`?q=${r.codigo}`)).toEqual([r.id]);
    expect(await buscar('?q=thames 1200')).toContain(r.id);
    expect(await buscar('?q=palermo&operacion=alquiler')).toContain(r.id);
    expect(await buscar('?q=palermo&operacion=venta')).not.toContain(r.id);
    expect(await buscar('?estado=activa')).not.toContain(r.id);
    expect((await admin.nav.pedir(propiedadesRuta.GET, '/api/v1/propiedades?estado=inventado', { metodo: 'GET' })).estado).toBe(400);
  });
});

describe('edición, precios y estados', () => {
  it('cambiar el precio pide permiso; cada cambio queda en el historial', async () => {
    const { id } = (await crear(agente, datos())).datos;
    // Sin cambiar el precio, el agente edita.
    expect((await editar(agente, id, datos({ titulo: 'Luminoso 3 ambientes' }))).estado).toBe(200);
    const subir = datos({ titulo: 'Luminoso 3 ambientes', operaciones: [{ operacion: 'venta', precio: 139000, moneda: 'USD', periodo: 'total' }] });
    expect((await editar(agente, id, subir)).datos.error.codigo).toBe('sin_permiso_precio');
    expect((await editar(tasador, id, subir)).estado).toBe(200);
    // Agregar alquiler y quitar venta.
    expect((await editar(admin, id, datos({ titulo: 'Luminoso 3 ambientes', operaciones: [{ operacion: 'alquiler', precio: null, moneda: 'ARS', periodo: 'mensual', precioVisible: false }] }))).estado).toBe(200);
    const { propiedad, precios } = (await ver(admin, id)).datos;
    expect(propiedad.titulo).toBe('Luminoso 3 ambientes');
    expect(propiedad.operaciones.map((o: { operacion: string }) => o.operacion)).toEqual(['alquiler']);
    // El historial de la venta se fue con la operación; la auditoría lo conserva.
    expect(precios).toEqual([]);
    const aud = await consulta<{ accion: string }>("SELECT accion FROM auditoria WHERE entidad = 'propiedades' AND entidad_id = ? ORDER BY id", [id]);
    expect(aud.map((a) => a.accion)).toEqual(['propiedades.creada', 'propiedades.editada', 'propiedades.editada', 'propiedades.editada']);
  });

  it('ciclo de estados: publicar y dar de baja tienen permiso propio; la baja pide motivo', async () => {
    const { id } = (await crear(agente, datos())).datos;
    expect((await estado(agente, id, { estado: 'pendiente_revision' })).estado).toBe(200);
    expect((await estado(agente, id, { estado: 'activa' })).estado).toBe(403);
    expect((await estado(agente, id, { estado: 'vendida' })).datos.error.codigo).toBe('transicion_invalida');
    expect((await estado(admin, id, { estado: 'activa', comentario: 'Fotos revisadas' })).estado).toBe(200);
    const [f] = await consulta<{ publicada_en: string | null }>('SELECT publicada_en FROM propiedades WHERE id = ?', [id]);
    expect(f!.publicada_en).not.toBeNull();
    // Reservar no vuelve a pedir publicación; volver de reservada a activa tampoco.
    expect((await estado(agente, id, { estado: 'reservada' })).estado).toBe(200);
    expect((await estado(agente, id, { estado: 'activa' })).estado).toBe(200);

    expect((await estado(agente, id, { estado: 'baja' })).estado).toBe(403);
    expect((await estado(admin, id, { estado: 'baja' })).datos.error.codigo).toBe('motivo_requerido');
    const perdida = (await consulta<{ id: number }>("SELECT id FROM motivos WHERE tipo = 'perdida_oportunidad' LIMIT 1"))[0]!.id;
    expect((await estado(admin, id, { estado: 'baja', motivoId: perdida })).datos.error.codigo).toBe('motivo_requerido');
    const motivo = (await consulta<{ id: number; nombre: string }>("SELECT id, nombre FROM motivos WHERE tipo = 'baja_propiedad' LIMIT 1"))[0]!;
    expect((await estado(admin, id, { estado: 'baja', motivoId: motivo.id })).estado).toBe(200);

    const { estados } = (await ver(admin, id)).datos;
    expect(estados.map((e: { nuevo: string }) => e.nuevo)).toEqual(['baja', 'activa', 'reservada', 'activa', 'pendiente_revision', 'borrador']);
    expect(estados[0].motivo).toBe(motivo.nombre);
    expect(estados[3].comentario).toBe('Fotos revisadas');
    // Las dadas de baja no aparecen en el listado salvo que se filtren.
    expect((await listar(admin)).filas.some((x) => x.id === id)).toBe(false);
    expect((await listar(admin, '?estado=baja')).filas.some((x) => x.id === id)).toBe(true);
  });

  it('pin exacto: queda confirmado y el punto público lo sigue; con ubicación exacta coinciden', async () => {
    const { id } = (await crear(agente, datos({ ubicacionPublica: 'exacta' }))).datos;
    const pin = { lat: -34.5889, lon: -58.4305 };
    const r = await agente.nav.pedir(ubicacionRuta.PUT as never, `/api/v1/propiedades/${id}/ubicacion`, { metodo: 'PUT', cuerpo: pin, ...p(id) });
    expect(r.estado).toBe(200);
    const leer = async () =>
      (await consulta<{ la: number; lo: number; pla: number; plo: number; c: number }>(
        'SELECT ST_Latitude(coordenadas) la, ST_Longitude(coordenadas) lo, ST_Latitude(coordenadas_publicas) pla, ST_Longitude(coordenadas_publicas) plo, coordenadas_confirmadas c FROM propiedades WHERE id = ?',
        [id],
      ))[0]!;
    let c = await leer();
    expect([c.la, c.lo, c.pla, c.plo, c.c]).toEqual([pin.lat, pin.lon, pin.lat, pin.lon, 1]);
    // Pasar a "oculta": el portal muestra solo el centro del barrio; el pin exacto no se pierde.
    expect((await editar(agente, id, datos({ ubicacionPublica: 'oculta' }))).estado).toBe(200);
    c = await leer();
    expect([c.la, c.lo]).toEqual([pin.lat, pin.lon]);
    expect(distanciaMetros({ lat: c.pla, lon: c.plo }, pin)).toBeGreaterThan(50);
    expect((await agente.nav.pedir(ubicacionRuta.PUT as never, `/api/v1/propiedades/${id}/ubicacion`, { metodo: 'PUT', cuerpo: { lat: 40, lon: -3 }, ...p(id) })).estado).toBe(400);
  });
});
