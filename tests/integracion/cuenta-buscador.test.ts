// Fase 3, bloque 3: cuenta del buscador (favoritos, comparador, alertas por correo y búsquedas sin
// resultado). Usa una localidad de Catamarca propia, así otras pruebas no se mezclan.
import { beforeAll, describe, expect, it } from 'vitest';
import * as bajaRuta from '@/app/api/v1/portal/alertas/baja/route';
import * as alertaRuta from '@/app/api/v1/portal/alertas/[id]/route';
import * as alertasRuta from '@/app/api/v1/portal/alertas/route';
import * as favoritoRuta from '@/app/api/v1/portal/favoritos/[id]/route';
import * as favoritosRuta from '@/app/api/v1/portal/favoritos/route';
import * as registroRuta from '@/app/api/v1/portal/registro/route';
import * as sinResultadoRuta from '@/app/api/v1/portal/sin-resultado/route';
import * as verificarRuta from '@/app/api/v1/portal/verificar/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import { comparar, demandaSinOferta, revisarAlertas } from '@/server/servicios/cuenta-buscador';
import { consulta, Navegador, sesionCon } from './ayudas';

type H = Parameters<Navegador['pedir']>[0];
type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let depto: number;
/** Localidad solo de esta prueba; vacia: otra sin nada publicado. */
let zona: number;
let vacia: number;
let n = 0;

const p = (id: number | string) => ({ params: { id: String(id) } });
const correoNuevo = () => `buscador${Date.now()}_${++n}@ejemplo.com`;

async function cuenta(): Promise<{ email: string; nav: Navegador; id: number }> {
  const email = correoNuevo();
  await new Navegador().pedir(registroRuta.POST as H, '/api/v1/portal/registro', { cuerpo: { nombre: 'Julia', apellido: 'Buscadora', email, clave: 'una-clave-segura', aceptaPolitica: true } });
  const [t] = await consulta<{ carga: unknown }>(
    `SELECT t.carga FROM trabajos t JOIN correos_enviados c ON c.id = JSON_EXTRACT(t.carga, '$.correoId') WHERE c.destinatario = ? ORDER BY t.id DESC LIMIT 1`,
    [email],
  );
  const carga = (typeof t!.carga === 'string' ? JSON.parse(t!.carga) : t!.carga) as { variables: { enlace: string } };
  const nav = new Navegador();
  expect((await nav.pedir(verificarRuta.POST as H, '/api/v1/portal/verificar', { cuerpo: { token: carga.variables.enlace.split('#t=')[1] } })).estado).toBe(200);
  const [c] = await consulta<{ id: number }>('SELECT id FROM cuentas_portal WHERE email = ?', [email]);
  return { email, nav, id: c!.id };
}

async function publicada(precio = 100000, estado = 'activa'): Promise<{ id: number; codigo: string }> {
  const r = await admin.nav.pedir(propiedadesRuta.POST as H, '/api/v1/propiedades', {
    cuerpo: { tipoId: depto, ubicacionId: zona, titulo: `Buscador ${Date.now().toString(36)}${++n}`, calle: 'Calle', altura: '10', ambientes: 2, operaciones: [{ operacion: 'venta', precio, moneda: 'USD', periodo: 'total' }], amenities: [] },
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  if (estado !== 'borrador') expect((await admin.nav.pedir(estadoRuta.POST as H, `/api/v1/propiedades/${r.datos.id}/estado`, { cuerpo: { estado }, ...p(r.datos.id) })).estado).toBe(200);
  return r.datos;
}

/** Correos de alerta encolados para el correo. */
async function alertasPara(email: string) {
  const r = await consulta<{ carga: unknown }>(
    `SELECT t.carga FROM trabajos t JOIN correos_enviados c ON c.id = JSON_EXTRACT(t.carga, '$.correoId')
      WHERE c.destinatario = ? AND JSON_UNQUOTE(JSON_EXTRACT(t.carga, '$.plantilla')) = 'portal.alerta' ORDER BY t.id`,
    [email],
  );
  return r.map((x) => (typeof x.carga === 'string' ? JSON.parse(x.carga) : x.carga) as { variables: Record<string, string> });
}

const crearAlerta = (nav: Navegador, cuerpo: Record<string, unknown>) => nav.pedir(alertasRuta.POST as H, '/api/v1/portal/alertas', { cuerpo });

beforeAll(async () => {
  admin = await sesionCon('admin');
  depto = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  const locs = await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE tipo = 'localidad' AND ruta LIKE '%Catamarca%' ORDER BY id DESC LIMIT 2");
  [zona, vacia] = [locs[0]!.id, locs[1]!.id];
  await consulta('DELETE FROM busquedas_sin_resultado WHERE descripcion LIKE ?', ['%Catamarca%']);
});

describe('favoritos', () => {
  it('se guardan con nota, solo publicadas, y cada cuenta ve las suyas', async () => {
    const [ana, beto] = [await cuenta(), await cuenta()];
    const pub = await publicada();
    const borrador = await publicada(90000, 'borrador');
    expect((await new Navegador().pedir(favoritosRuta.GET as H, '/api/v1/portal/favoritos', { metodo: 'GET' })).datos).toEqual({ sesion: false, ids: [] });

    const guardar = (s: { nav: Navegador }, id: number, cuerpo: unknown = {}) => s.nav.pedir(favoritoRuta.PUT as H, `/api/v1/portal/favoritos/${id}`, { metodo: 'PUT', cuerpo, ...p(id) });
    expect((await guardar(ana, borrador.id)).estado).toBe(404);
    expect((await guardar(ana, pub.id)).estado).toBe(204);
    expect((await guardar(ana, pub.id, { nota: 'Preguntar por la cochera' })).estado).toBe(204);
    expect((await ana.nav.pedir(favoritosRuta.GET as H, '/api/v1/portal/favoritos', { metodo: 'GET' })).datos.ids).toEqual([pub.id]);
    expect((await beto.nav.pedir(favoritosRuta.GET as H, '/api/v1/portal/favoritos', { metodo: 'GET' })).datos.ids).toEqual([]);
    expect((await consulta<{ nota: string }>('SELECT nota FROM favoritos WHERE cuenta_id = ? AND propiedad_id = ?', [ana.id, pub.id]))[0]!.nota).toBe('Preguntar por la cochera');
    // Cuenta para las estadísticas de la propiedad, sin decir quién.
    expect((await consulta("SELECT id FROM eventos_portal WHERE tipo = 'favorito' AND propiedad_id = ?", [pub.id])).length).toBe(1);

    expect((await ana.nav.pedir(favoritoRuta.DELETE as H, `/api/v1/portal/favoritos/${pub.id}`, { metodo: 'DELETE', ...p(pub.id) })).estado).toBe(204);
    expect((await ana.nav.pedir(favoritosRuta.GET as H, '/api/v1/portal/favoritos', { metodo: 'GET' })).datos.ids).toEqual([]);
  });

  it('el comparador trae hasta 4 publicadas, en el orden pedido', async () => {
    const [a, b, c, d, e] = [await publicada(), await publicada(), await publicada(), await publicada(), await publicada()];
    const borrador = await publicada(1, 'borrador');
    const r = await comparar([b.codigo, a.codigo.toLowerCase(), borrador.codigo, 'no-existe', c.codigo]);
    expect(r.map((f) => f.codigo)).toEqual([b.codigo, a.codigo, c.codigo]);
    expect(await comparar([a.codigo, b.codigo, c.codigo, d.codigo, e.codigo])).toHaveLength(4);
  });
});

describe('alertas por correo', () => {
  it('avisan solo lo nuevo, una vez, a la cuenta que la creó; se pausan con el enlace del correo', async () => {
    await publicada(); // ya estaba publicada: no se avisa
    const ana = await cuenta();
    const consultaAlerta = `?op=venta&ubic=${zona}&max=500000&pagina=2&orden=precio_asc`;
    const r = await crearAlerta(ana.nav, { consulta: consultaAlerta, frecuencia: 'inmediata', nombre: null });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.id as number;
    const [guardada] = await consulta<{ nombre: string; criterios: unknown }>('SELECT nombre, criterios FROM busquedas_guardadas WHERE id = ?', [id]);
    expect(guardada!.nombre).toMatch(/^Propiedades en venta en .*Catamarca/);
    expect(typeof guardada!.criterios === 'string' ? JSON.parse(guardada!.criterios) : guardada!.criterios).toEqual({ operacion: 'venta', ubicacion: zona, moneda: undefined, precioMax: 500000 } as never);
    expect((await crearAlerta(ana.nav, { consulta: consultaAlerta, frecuencia: 'diaria' })).datos.error.codigo).toBe('alerta_repetida');
    expect((await crearAlerta(new Navegador(), { consulta: consultaAlerta, frecuencia: 'diaria' })).estado).toBe(401);

    await revisarAlertas(new Date(Date.now() + 60_000));
    expect(await alertasPara(ana.email)).toHaveLength(0);

    const nueva = await publicada(250000);
    const cara = await publicada(900000);
    await revisarAlertas(new Date(Date.now() + 120_000));
    const correos = await alertasPara(ana.email);
    expect(correos).toHaveLength(1);
    const v = correos[0]!.variables;
    expect(v.cantidad).toBe('1 propiedad nueva');
    expect(v.lista).toContain('USD 250.000');
    expect(v.lista).not.toContain('USD 900.000');
    expect(v.enlace).toContain(`/buscar?op=venta&ubic=${zona}&max=500000`);
    expect((await consulta('SELECT id FROM coincidencias WHERE busqueda_guardada_id = ? AND propiedad_id = ? AND notificado_persona_en IS NOT NULL', [id, nueva.id])).length).toBe(1);
    expect((await consulta('SELECT id FROM coincidencias WHERE busqueda_guardada_id = ? AND propiedad_id = ?', [id, cara.id])).length).toBe(0);
    await revisarAlertas(new Date(Date.now() + 180_000));
    expect(await alertasPara(ana.email)).toHaveLength(1);

    // Pausar desde el correo: con la firma del enlace, sin sesión.
    const baja = new URL(v.baja!);
    const [a, f] = [Number(baja.searchParams.get('a')), baja.searchParams.get('f')!];
    expect(a).toBe(id);
    expect((await new Navegador().pedir(bajaRuta.POST as H, '/api/v1/portal/alertas/baja', { cuerpo: { a, f: `${f.slice(0, -1)}x` } })).estado).toBe(404);
    expect((await new Navegador().pedir(bajaRuta.POST as H, '/api/v1/portal/alertas/baja', { cuerpo: { a, f } })).estado).toBe(204);
    expect((await consulta<{ activa: number }>('SELECT activa FROM busquedas_guardadas WHERE id = ?', [id]))[0]!.activa).toBe(0);
    await publicada(260000);
    await revisarAlertas(new Date(Date.now() + 240_000));
    expect(await alertasPara(ana.email)).toHaveLength(1);
  });

  it('las diarias salen desde las 9 de Argentina; otra cuenta no puede tocarlas; borrar limpia todo', async () => {
    const [ana, beto] = [await cuenta(), await cuenta()];
    const r = await crearAlerta(ana.nav, { consulta: `?op=venta&ubic=${zona}&min=700000`, frecuencia: 'diaria' });
    const id = r.datos.id as number;
    const nueva = await publicada(750000);
    const hoy = (hora: number) => {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
      return new Date(`${f}T${String(hora).padStart(2, '0')}:00:00-03:00`);
    };
    // Antes de las 9 no sale; mañana a las 10 sí (la creó hoy).
    await revisarAlertas(hoy(8));
    expect(await alertasPara(ana.email)).toHaveLength(0);
    await revisarAlertas(new Date(hoy(10).getTime() + 86_400_000));
    expect((await alertasPara(ana.email)).map((c) => c.variables.lista)).toEqual([expect.stringContaining('USD 750.000')]);

    const cambiar = (s: { nav: Navegador }, cuerpo: unknown) => s.nav.pedir(alertaRuta.PATCH as H, `/api/v1/portal/alertas/${id}`, { metodo: 'PATCH', cuerpo, ...p(id) });
    expect((await cambiar(beto, { frecuencia: 'semanal' })).estado).toBe(404);
    expect((await beto.nav.pedir(alertaRuta.DELETE as H, `/api/v1/portal/alertas/${id}`, { metodo: 'DELETE', ...p(id) })).estado).toBe(404);
    expect((await cambiar(ana, { frecuencia: 'semanal', nombre: 'Lo caro' })).estado).toBe(204);
    expect((await consulta('SELECT id FROM busquedas_guardadas WHERE id = ? AND frecuencia = ? AND nombre = ?', [id, 'semanal', 'Lo caro'])).length).toBe(1);
    expect((await ana.nav.pedir(alertasRuta.GET as H, '/api/v1/portal/alertas', { metodo: 'GET' })).datos.alertas).toMatchObject([{ id, nombre: 'Lo caro', frecuencia: 'semanal', activa: true }]);

    expect((await ana.nav.pedir(alertaRuta.DELETE as H, `/api/v1/portal/alertas/${id}`, { metodo: 'DELETE', ...p(id) })).estado).toBe(204);
    expect(await consulta('SELECT id FROM busquedas_guardadas WHERE id = ?', [id])).toHaveLength(0);
    expect(await consulta('SELECT id FROM coincidencias WHERE busqueda_guardada_id = ?', [id])).toHaveLength(0);
    expect(nueva.id).toBeGreaterThan(0);
  });
});

describe('búsquedas sin resultado', () => {
  const informar = (consultaSitio: string, cabeceras: Record<string, string> = {}) =>
    new Navegador().pedir(sinResultadoRuta.POST as H, '/api/v1/portal/sin-resultado', { cuerpo: { consulta: consultaSitio }, cabeceras: { 'x-forwarded-for': '203.0.113.7', ...cabeceras } });

  it('se registran agrupadas, una vez por día y visitante, y solo si de verdad no hubo resultados', async () => {
    const q = `?op=alquiler&ubic=${vacia}&amb=4&pagina=1`;
    expect((await informar(q)).estado).toBe(204);
    await informar(q);
    await informar(q, { 'x-forwarded-for': '203.0.113.8' });
    await informar(q, { 'user-agent': 'Googlebot/2.1' });
    // Con resultados (o sin ningún filtro) no se registra.
    await informar(`?op=venta&ubic=${zona}`);
    await informar('?pagina=2');
    const r = await consulta<{ descripcion: string; criterios: unknown }>('SELECT descripcion, criterios FROM busquedas_sin_resultado WHERE descripcion LIKE ?', ['%Catamarca%']);
    expect(r).toHaveLength(2);
    expect(r[0]!.descripcion).toMatch(/^Propiedades en alquiler en .*Catamarca, 4 ambientes o más$/);
    const d = await demandaSinOferta(30, 100);
    expect(d.filas.find((x) => x.descripcion === r[0]!.descripcion)).toMatchObject({ veces: 2, criterios: { operacion: 'alquiler', ubicacion: vacia, ambientes: 4 } });
  });
});
