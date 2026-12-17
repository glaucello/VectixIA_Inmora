// Fase 3, bloque 4: estadísticas diarias de cada propiedad en el sitio. Eventos del portal, consultas y
// visitas realizadas se consolidan por día de Argentina; recalcular no suma dos veces.
import { beforeAll, describe, expect, it } from 'vitest';
import * as consultasRuta from '@/app/api/v1/portal/consultas/route';
import * as eventosRuta from '@/app/api/v1/portal/eventos/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import { fechaAr } from '@/dominio/agenda';
import { rangoDia, sumarDias } from '@/dominio/estadisticas';
import { COOKIE_ACCESO } from '@/server/seguridad/cookies';
import { consolidar, masVistas, purgarEventos, rendimiento } from '@/server/servicios/estadisticas';
import { sesionDesdeToken, type Usuario } from '@/server/servicios/sesion';
import { consulta, Navegador, sesionCon } from './ayudas';

type H = Parameters<Navegador['pedir']>[0];
let admin: Awaited<ReturnType<typeof sesionCon>>;
let usuario: Usuario;
let prop: { id: number; codigo: string };
let n = 0;
const hoy = () => fechaAr(new Date());

async function publicada() {
  const depto = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  const zona = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE tipo = 'localidad' AND ruta LIKE '%Catamarca%' ORDER BY id DESC LIMIT 1"))[0]!.id;
  const r = await admin.nav.pedir(propiedadesRuta.POST as H, '/api/v1/propiedades', {
    cuerpo: { tipoId: depto, ubicacionId: zona, titulo: `Estadísticas ${Date.now().toString(36)}`, calle: 'Calle', altura: '10', ambientes: 2, operaciones: [{ operacion: 'venta', precio: 100000, moneda: 'USD', periodo: 'total' }], amenities: [] },
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  expect((await admin.nav.pedir(estadoRuta.POST as H, `/api/v1/propiedades/${r.datos.id}/estado`, { cuerpo: { estado: 'activa' }, params: { id: String(r.datos.id) } })).estado).toBe(200);
  return r.datos as { id: number; codigo: string };
}

const evento = (nav: Navegador, tipo: string, ip: string, agente = 'Mozilla/5.0') =>
  nav.pedir(eventosRuta.POST as H, '/api/v1/portal/eventos', { cuerpo: { tipo, propiedadId: prop.id }, cabeceras: { 'x-forwarded-for': ip, 'user-agent': agente } });

const fila = async (fecha: string) =>
  (await consulta<Record<string, number>>('SELECT vistas, visitantes, favoritos, consultas, clics_whatsapp, descargas_pdf, visitas_realizadas FROM propiedad_estadisticas_diarias WHERE propiedad_id = ? AND fecha = ?', [prop.id, fecha]))[0];

beforeAll(async () => {
  admin = await sesionCon('admin');
  usuario = (await sesionDesdeToken(admin.nav.cookies.get(COOKIE_ACCESO)))!;
  prop = await publicada();
});

describe('estadísticas diarias', () => {
  it('consolida vistas, clics, consultas y visitas por día de Argentina, sin robots ni equipo', async () => {
    // Tres personas miran la ficha; una recarga (no suma); un robot y alguien del equipo no cuentan.
    for (const ip of ['198.51.100.1', '198.51.100.2', '198.51.100.3', '198.51.100.1']) expect((await evento(new Navegador(), 'vista_ficha', ip)).estado).toBe(204);
    await evento(new Navegador(), 'vista_ficha', '198.51.100.9', 'Googlebot/2.1');
    await evento(admin.nav, 'vista_ficha', '198.51.100.10');
    await evento(new Navegador(), 'clic_whatsapp', '198.51.100.2');
    expect((await consulta('SELECT id FROM eventos_portal WHERE propiedad_id = ? AND visitante IS NOT NULL', [prop.id])).length).toBe(5);

    // Una consulta desde la ficha y una visita hecha hoy.
    const c = await new Navegador().pedir(consultasRuta.POST as H, '/api/v1/portal/consultas', {
      cuerpo: { tipo: 'consulta', aceptaPolitica: true, aceptaComunicaciones: false, propiedadId: prop.id, nombre: 'Ana', apellido: 'Estadística', telefono: `11${String(Date.now()).slice(-8)}`, email: `ana.${Date.now()}@ejemplo.com` },
      cabeceras: { 'x-forwarded-for': '198.51.100.20' },
    });
    expect(c.estado, JSON.stringify(c.datos)).toBe(202);
    const persona = (await consulta<{ persona_id: number }>('SELECT persona_id FROM consultas WHERE propiedad_id = ? ORDER BY id DESC LIMIT 1', [prop.id]))[0]!.persona_id;
    const inicio = new Date(rangoDia(hoy()).desde.getTime() + 3_600_000);
    await consulta("INSERT INTO visitas (propiedad_id, persona_id, agente_id, inicio, fin, estado) VALUES (?, ?, ?, ?, ?, 'realizada'), (?, ?, ?, ?, ?, 'cancelada')", [
      prop.id, persona, admin.id, inicio, new Date(inicio.getTime() + 1_800_000),
      prop.id, persona, admin.id, inicio, new Date(inicio.getTime() + 1_800_000),
    ]);
    // Un evento de ayer (a las 23:30 de Argentina, que en UTC ya es hoy) va al día de ayer.
    const ayer = sumarDias(hoy(), -1);
    await consulta("INSERT INTO eventos_portal (tipo, propiedad_id, visitante, es_bot, creado_en) VALUES ('vista_ficha', ?, 'ayer', 0, ?)", [prop.id, new Date(rangoDia(hoy()).desde.getTime() - 1_800_000)]);

    await consolidar(2);
    expect(await fila(hoy())).toEqual({ vistas: 3, visitantes: 3, favoritos: 0, consultas: 1, clics_whatsapp: 1, descargas_pdf: 0, visitas_realizadas: 1 });
    expect(await fila(ayer)).toMatchObject({ vistas: 1, visitantes: 1, consultas: 0 });

    // Recalcular deja lo mismo.
    await consolidar(2);
    expect((await fila(hoy()))!.vistas).toBe(3);
    expect((await consulta('SELECT fecha FROM propiedad_estadisticas_diarias WHERE propiedad_id = ?', [prop.id])).length).toBe(2);

    const r = await rendimiento(usuario, prop.id);
    expect(r.dias).toHaveLength(30);
    expect(r.dias.at(-1)).toMatchObject({ fecha: hoy(), vistas: 3, consultas: 1 });
    expect(r.actual).toMatchObject({ vistas: 4, consultas: 1, clicsWhatsapp: 1, visitasRealizadas: 1 });
    expect(r.anterior.vistas).toBe(0);
    expect(r.tasa).toBe(25);
    expect((await masVistas(500)).filas.find((f) => f.id === prop.id)).toMatchObject({ vistas: 4, consultas: 1, codigo: prop.codigo });
  });

  it('borra los eventos crudos de más de 400 días y deja lo consolidado', async () => {
    const viejo = new Date(rangoDia(sumarDias(hoy(), -401)).desde.getTime());
    await consulta("INSERT INTO eventos_portal (tipo, propiedad_id, visitante, es_bot, creado_en) VALUES ('vista_ficha', ?, ?, 0, ?)", [prop.id, `viejo${++n}`, viejo]);
    expect(await purgarEventos()).toBeGreaterThanOrEqual(1);
    expect(await consulta('SELECT id FROM eventos_portal WHERE propiedad_id = ? AND creado_en < ?', [prop.id, rangoDia(sumarDias(hoy(), -400)).desde])).toHaveLength(0);
    expect((await fila(hoy()))!.vistas).toBe(3);
  });

  it('otro agente sin acceso a la propiedad no ve sus estadísticas', async () => {
    const agente = await sesionCon('agente');
    const u = (await sesionDesdeToken(agente.nav.cookies.get(COOKIE_ACCESO)))!;
    await expect(rendimiento(u, prop.id)).rejects.toMatchObject({ estado: 404 });
  });
});
