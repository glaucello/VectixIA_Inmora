// Importación de cartera: vista previa con errores y advertencias, confirmación, duplicados y permisos.
import { beforeAll, describe, expect, it } from 'vitest';
import * as importacionesRuta from '@/app/api/v1/importaciones/route';
import * as importacionRuta from '@/app/api/v1/importaciones/[id]/route';
import * as confirmarRuta from '@/app/api/v1/importaciones/[id]/confirmar/route';
import * as cancelarRuta from '@/app/api/v1/importaciones/[id]/cancelar/route';
import * as plantillaRuta from '@/app/api/v1/importaciones/plantilla/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let agente: Sesion;
let palermo: number;
let departamento: number;

beforeAll(async () => {
  admin = await sesionCon('admin');
  agente = await sesionCon('agente');
  palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  departamento = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
});

/** Calle única por corrida: la base de pruebas conserva lo cargado antes. */
const calle = (n: string) => `Calle ${n} ${Date.now().toString(36)}`;

const subir = (s: Sesion, contenido: string | Buffer, nombre = 'cartera.csv') => {
  const f = new FormData();
  f.append('archivo', new Blob([new Uint8Array(Buffer.from(contenido))], { type: 'text/csv' }), nombre);
  return s.nav.pedir(importacionesRuta.POST, '/api/v1/importaciones', { formulario: f });
};
const p = (id: number) => ({ params: { id: String(id) } });
const ver = (s: Sesion, id: number) => s.nav.pedir(importacionRuta.GET as never, `/api/v1/importaciones/${id}`, { metodo: 'GET', ...p(id) });
const confirmar = (s: Sesion, id: number, incluirAdvertencias = false) =>
  s.nav.pedir(confirmarRuta.POST as never, `/api/v1/importaciones/${id}/confirmar`, { cuerpo: { incluirAdvertencias }, ...p(id) });
const cancelar = (s: Sesion, id: number) => s.nav.pedir(cancelarRuta.POST as never, `/api/v1/importaciones/${id}/cancelar`, { cuerpo: {}, ...p(id) });

type Fila = { fila: number; estado: string; errores: string[]; advertencias: string[]; propiedadId: number | null; codigo: string | null };
const filasDe = async (s: Sesion, id: number) => (await ver(s, id)).datos.filas as Fila[];

describe('vista previa', () => {
  let id: number;
  const repetida = calle('Repetida');
  const yaCargada = calle('Cargada');

  beforeAll(async () => {
    // Una propiedad ya cargada a mano, para que la planilla la detecte como posible duplicado.
    const r = await admin.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', {
      cuerpo: { tipoId: departamento, ubicacionId: palermo, titulo: null, calle: yaCargada, altura: '100', operaciones: [{ operacion: 'venta', precio: 100000, moneda: 'USD', periodo: 'total' }], amenities: [] },
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);

    const csv = [
      'Tipo;Ubicación;Calle;Altura;Precio venta;Moneda venta;Precio alquiler;Ambientes;Sup. total;Sup. cubierta;Características;Captador;Columna rara',
      `Departamento;Palermo, CABA;${calle('Ok')};1;"145.000";USD;;3;72;65;Balcón | Terraza;${agente.email};x`, // 2: ok
      `Casa;Palermo, CABA;${repetida};10;consultar;;;;;;Jacuzzi volador;;`, // 3: advertencia (característica desconocida)
      `Castillo;Palermo, CABA;;;100000;;;;;;;;`, // 4: tipo desconocido
      `PH;Inexistentópolis;;;100000;;;;;;;;`, // 5: ubicación desconocida
      `PH;Palermo, CABA;;;;;;;;;;;`, // 6: sin precio
      `Departamento;Palermo, CABA;;;100000;euros;850.000;tres;50;80;;nadie@ejemplo.com;`, // 7: varios errores
      `Casa;Palermo, CABA;${repetida};10;200000;;;;;;;;`, // 8: misma dirección que la 3
      `Departamento;Palermo, CABA;${yaCargada};100;90000;;;;;;;;`, // 9: ya cargada
      `Local;Palermo, CABA;;;;;"1.200.000";;;;;;`, // 10: ok, alquiler en pesos por defecto
    ].join('\r\n');
    const s = await subir(admin, csv);
    expect(s.estado).toBe(201);
    id = s.datos.id;
  });

  it('valida cada fila sin crear nada y deja la importación lista', async () => {
    const r = await ver(admin, id);
    expect(r.estado).toBe(200);
    expect(r.datos.importacion).toMatchObject({ estado: 'lista', total: 9, errores: 4, importadas: 0 });
    const f = Object.fromEntries((r.datos.filas as Fila[]).map((x) => [x.fila, x]));
    expect(f[2]).toMatchObject({ estado: 'ok', errores: [], advertencias: [] });
    expect(f[10]).toMatchObject({ estado: 'ok' });
    expect(f[3]!.estado).toBe('advertencia');
    expect(f[3]!.advertencias.join()).toMatch(/Jacuzzi volador/);
    expect(f[4]!.errores.join()).toMatch(/Tipo "Castillo" desconocido/);
    expect(f[5]!.errores.join()).toMatch(/No encontramos la ubicación "Inexistentópolis"/);
    expect(f[6]!.errores.join()).toMatch(/Falta el precio/);
    const e7 = f[7]!.errores.join(' | ');
    expect(e7).toMatch(/Moneda de venta: "euros"/);
    expect(e7).toMatch(/Ambientes: "tres" no es un número/);
    expect(e7).toMatch(/Captador "nadie@ejemplo.com"/);
    expect(f[7]!.estado).toBe('error');
    expect(f[8]).toMatchObject({ estado: 'advertencia' });
    expect(f[8]!.advertencias.join()).toMatch(/Misma dirección que la fila 3/);
    expect(f[9]!.advertencias.join()).toMatch(/Ya hay una propiedad con esa dirección \(P-\d{4}\)/);
    const [c] = await consulta<{ n: number }>("SELECT COUNT(*) n FROM propiedades WHERE calle IN (?, ?)", [repetida, calle('Ok')]);
    expect(Number(c!.n)).toBe(0);
  });

  it('la cubierta mayor que la total se informa con el nombre de la columna', async () => {
    const r = await subir(admin, `Tipo;Ubicación;Precio venta;Sup. total;Sup. cubierta\nDepartamento;Palermo, CABA;1000;50;80\n`);
    const [f] = await filasDe(admin, r.datos.id);
    expect(f!.estado).toBe('error');
    expect(f!.errores.join()).toMatch(/^Sup\. cubierta: /);
  });

  it('confirmar crea las filas listas, omite las de revisar y no se puede repetir', async () => {
    const r = await confirmar(admin, id);
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ estado: 'terminada', importadas: 2 });
    const f = Object.fromEntries((await filasDe(admin, id)).map((x) => [x.fila, x]));
    expect(f[2]).toMatchObject({ estado: 'importada' });
    expect(f[2]!.codigo).toMatch(/^P-\d{4}$/);
    expect(f[3]!.estado).toBe('omitida');
    expect(f[4]!.estado).toBe('error');

    const [prop] = await consulta<{ estado: string; origen: string; captador_id: number; ambientes: number }>(
      'SELECT estado, origen, captador_id, ambientes FROM propiedades WHERE id = ?',
      [f[2]!.propiedadId],
    );
    expect(prop).toMatchObject({ estado: 'borrador', origen: 'importacion', captador_id: agente.id, ambientes: 3 });
    const ops = await consulta<{ operacion: string; precio: string; moneda: string }>('SELECT operacion, precio, moneda FROM propiedad_operaciones WHERE propiedad_id = ?', [f[10]!.propiedadId]);
    expect(ops).toEqual([{ operacion: 'alquiler', precio: expect.stringMatching(/^1200000/), moneda: 'ARS' }]);
    const am = await consulta('SELECT 1 FROM propiedad_amenities WHERE propiedad_id = ?', [f[2]!.propiedadId]);
    expect(am).toHaveLength(2);

    expect((await confirmar(admin, id)).estado).toBe(409);
    const aud = await consulta("SELECT 1 FROM auditoria WHERE accion = 'importaciones.confirmada' AND entidad_id = ?", [id]);
    expect(aud).toHaveLength(1);
  });

  it('con advertencias incluidas, también crea las filas para revisar', async () => {
    const otra = calle('Incluida');
    const r = await subir(admin, `Tipo;Ubicación;Calle;Altura;Precio venta;Características\nCasa;Palermo, CABA;${otra};5;1000;Pileta olímpica de lava\n`);
    expect(r.datos.estado).toBe('lista');
    const c = await confirmar(admin, r.datos.id, true);
    expect(c.datos).toMatchObject({ estado: 'terminada', importadas: 1 });
    const [f] = await filasDe(admin, r.datos.id);
    expect(f).toMatchObject({ estado: 'importada' });
  });

  it('"activa" publica si la persona tiene el permiso', async () => {
    const r = await subir(admin, `Tipo;Ubicación;Precio venta;Estado\nDepartamento;Palermo, CABA;1000;activa\n`);
    await confirmar(admin, r.datos.id);
    const [f] = await filasDe(admin, r.datos.id);
    const [prop] = await consulta<{ estado: string }>('SELECT estado FROM propiedades WHERE id = ?', [f!.propiedadId]);
    expect(prop!.estado).toBe('activa');
  });
});

describe('archivos inválidos', () => {
  it('faltan columnas obligatorias', async () => {
    const r = await subir(admin, 'Calle;Altura\nGorriti;4500\n');
    expect(r.estado).toBe(400);
    expect(r.datos.error.codigo).toBe('columnas_faltantes');
    expect(r.datos.error.mensaje).toMatch(/Tipo, Ubicación/);
  });

  it('solo encabezado, .xls viejo y sin archivo', async () => {
    expect((await subir(admin, 'Tipo;Ubicación\n')).datos.error.codigo).toBe('sin_filas');
    expect((await subir(admin, 'xx', 'viejo.xls')).datos.error.codigo).toBe('archivo_invalido');
    const sin = await admin.nav.pedir(importacionesRuta.POST, '/api/v1/importaciones', { formulario: new FormData() });
    expect(sin).toMatchObject({ estado: 400, datos: { error: { codigo: 'sin_archivo' } } });
  });

  it('si todas las filas tienen error queda "con errores" y no se puede confirmar, pero sí descartar', async () => {
    const r = await subir(admin, 'Tipo;Ubicación;Precio venta\nCastillo;Palermo, CABA;1\n');
    expect(r.datos.estado).toBe('con_errores');
    expect((await confirmar(admin, r.datos.id)).estado).toBe(409);
    expect((await cancelar(admin, r.datos.id)).estado).toBe(200);
    expect((await ver(admin, r.datos.id)).datos.importacion.estado).toBe('cancelada');
    expect((await cancelar(admin, r.datos.id)).estado).toBe(409);
  });

  it('una importación que no existe da 404', async () => {
    expect((await ver(admin, 999999999)).estado).toBe(404);
  });
});

describe('permisos', () => {
  it('el agente no puede importar ni ver importaciones', async () => {
    expect((await subir(agente, 'Tipo;Ubicación;Precio venta\nPH;Palermo, CABA;1\n')).estado).toBe(403);
    expect((await agente.nav.pedir(importacionesRuta.GET, '/api/v1/importaciones', { metodo: 'GET' })).estado).toBe(403);
    expect((await agente.nav.pedir(plantillaRuta.GET, '/api/v1/importaciones/plantilla', { metodo: 'GET' })).estado).toBe(403);
  });

  it('la plantilla se descarga como CSV', async () => {
    const r = await admin.nav.pedir(plantillaRuta.GET, '/api/v1/importaciones/plantilla', { metodo: 'GET' });
    expect(r.estado).toBe(200);
    expect(r.res.headers.get('content-type')).toMatch(/text\/csv/);
    expect(r.res.headers.get('content-disposition')).toMatch(/attachment/);
    const b = Buffer.from(await r.res.arrayBuffer());
    expect([...b.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM: Excel la abre con acentos
    expect(b.toString('utf8')).toMatch(/Tipo;Ubicación;/);
  });

  it('el historial lista lo importado', async () => {
    const r = await admin.nav.pedir(importacionesRuta.GET, '/api/v1/importaciones', { metodo: 'GET' });
    expect(r.estado).toBe(200);
    expect(r.datos.length).toBeGreaterThan(0);
    expect(r.datos[0]).toHaveProperty('archivo');
  });
});
