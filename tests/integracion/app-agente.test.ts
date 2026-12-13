// App del agente (bloque 9): "Mi día" muestra solo lo propio, las llaves según permiso y alcance, la
// devolución al salir, la ficha de la calle y las rutas públicas de instalación.
import { beforeAll, describe, expect, it } from 'vitest';
import * as iconoRuta from '@/app/api/v1/app/icono/[tamano]/route';
import * as manifiestoRuta from '@/app/api/v1/app/manifiesto/route';
import * as movRuta from '@/app/api/v1/llaves/[id]/movimientos/route';
import * as llavesPropRuta from '@/app/api/v1/propiedades/[id]/llaves/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as visitaRuta from '@/app/api/v1/visitas/[id]/route';
import * as sw from '@/app/sw.js/route';
import { devolucionPrevista } from '@/dominio/app-agente';
import { fechaAr, sumarDias } from '@/dominio/agenda';
import { unirPermisos } from '@/dominio/permisos';
import { pool } from '@/server/db';
import { permisosDe } from '@/server/repos/usuarios';
import { fichaCalle, miDia, visitaPropia } from '@/server/servicios/app-agente';
import type { Usuario } from '@/server/servicios/sesion';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let agente: Sesion;
let otro: Sesion;
let uAgente: Usuario;
let uOtro: Usuario;
let propiedad: { id: number; codigo: string };
let llave: number;
let persona: number;
const marca = Date.now().toString(36);
const p = (id: number) => ({ params: { id: String(id) } });
const hoy = fechaAr(new Date());
const HORA = 3_600_000;

const usuario = async (s: Sesion): Promise<Usuario> => ({ id: s.id, email: s.email, nombre: 'Prueba', esSoporte: false, roles: [], permisos: unirPermisos(await permisosDe(pool(), s.id)), sesionId: 0 });

/** Visita directa en la base: el servicio no deja agendar en el pasado. */
async function visita(agenteId: number, inicio: Date, estado = 'confirmada', creadoPor = agenteId): Promise<number> {
  await consulta('INSERT INTO visitas (propiedad_id, persona_id, agente_id, inicio, fin, estado, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?)', [propiedad.id, persona, agenteId, inicio, new Date(inicio.getTime() + 45 * 60_000), estado, creadoPor]);
  return (await consulta<{ id: number }>('SELECT MAX(id) AS id FROM visitas'))[0]!.id;
}
const enDia = (dias: number, hora: string) => new Date(`${sumarDias(hoy, dias)}T${hora}:00.000-03:00`);

beforeAll(async () => {
  agente = await sesionCon('agente');
  otro = await sesionCon('agente');
  [uAgente, uOtro] = [await usuario(agente), await usuario(otro)];
  const palermo = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE ruta = 'Palermo, CABA'"))[0]!.id;
  const tipo = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  const r = await agente.nav.pedir(propiedadesRuta.POST, '/api/v1/propiedades', {
    cuerpo: { tipoId: tipo, ubicacionId: palermo, titulo: `Depto Calle ${marca}`, calle: 'Calle Siete', altura: '1234', amenities: [], operaciones: [{ operacion: 'venta', precio: 99000, moneda: 'USD', periodo: 'total' }] },
  });
  if (r.estado !== 201) throw new Error(JSON.stringify(r.datos));
  propiedad = r.datos;
  propiedad.codigo = (await consulta<{ codigo: string }>('SELECT codigo FROM propiedades WHERE id = ?', [propiedad.id]))[0]!.codigo;
  const l = await agente.nav.pedir(llavesPropRuta.POST as never, `/api/v1/propiedades/${propiedad.id}/llaves`, { cuerpo: { codigo: `A${marca}`.slice(0, 20), descripcion: null }, ...p(propiedad.id) });
  if (l.estado !== 201) throw new Error(JSON.stringify(l.datos));
  llave = l.datos.id;
  await consulta("INSERT INTO personas (nombre, apellido) VALUES ('Ana', ?)", [marca]);
  persona = (await consulta<{ id: number }>('SELECT id FROM personas WHERE apellido = ?', [marca]))[0]!.id;
});

describe('mi día', () => {
  it('trae solo lo que está a cargo de la persona ese día, sin las canceladas', async () => {
    const mia = await visita(agente.id, enDia(5, '10:00'));
    await visita(agente.id, enDia(5, '12:00'), 'cancelada');
    await visita(otro.id, enDia(5, '10:00'), 'confirmada', agente.id); // la agendó pero la hace otra persona
    await visita(agente.id, enDia(6, '00:00'));
    const d = await miDia(uAgente, sumarDias(hoy, 5));
    expect(d.visitas.map((v) => v.id)).toEqual([mia]);
    expect(d.visitas[0]!.lugar).toMatchObject({ id: propiedad.id, destino: { direccion: 'Calle Siete 1234', punto: null } });
    expect(d.visitas[0]!.lugar.lugarFotos).toBeGreaterThan(0);
  });

  it('una fecha inválida muestra hoy', async () => {
    expect((await miDia(uAgente, '2026-99-99')).fecha).toBe(hoy);
    expect((await miDia(uAgente)).fecha).toBe(hoy);
  });

  it('avisa las devoluciones que faltan de días anteriores, solo las propias', async () => {
    const vieja = await visita(agente.id, enDia(-3, '10:00'));
    await visita(otro.id, enDia(-3, '10:00'), 'confirmada', agente.id);
    expect((await miDia(uAgente)).pendientes.map((v) => v.id)).toEqual([vieja]);
  });

  it('sin permiso de visitas, no', async () => {
    await expect(miDia({ ...uAgente, permisos: {} })).rejects.toMatchObject({ estado: 403 });
  });
});

describe('llaves desde la calle', () => {
  it('se retira con el plazo de la visita y se ve quién la tiene', async () => {
    const id = await visita(agente.id, enDia(7, '10:00'));
    const antes = (await miDia(uAgente, sumarDias(hoy, 7))).visitas.find((v) => v.id === id)!;
    expect(antes.lugar.llaves[0]).toMatchObject({ estado: 'en_oficina', puede: { retirar: true, devolver: false } });
    const r = await agente.nav.pedir(movRuta.POST as never, `/api/v1/llaves/${llave}/movimientos`, {
      cuerpo: { tipo: 'retiro', usuarioId: agente.id, tercero: null, devolucionPrevista: devolucionPrevista(antes.fin, new Date()), comentario: null },
      ...p(llave),
    });
    expect(r.estado).toBeLessThan(300);
    const despues = (await miDia(uAgente, sumarDias(hoy, 7))).visitas.find((v) => v.id === id)!;
    expect(despues.lugar.llaves[0]).toMatchObject({ estado: 'retirada', laTengo: true, vencida: false, puede: { retirar: false, devolver: true } });
  });

  it('quien visita una propiedad que captó otra persona ve la llave, pero no la mueve ni sube fotos', async () => {
    await visita(otro.id, enDia(7, '15:00'));
    const l = (await miDia(uOtro, sumarDias(hoy, 7))).visitas[0]!.lugar;
    expect(l.llaves[0]).toMatchObject({ laTengo: false, puede: { retirar: false, devolver: false } });
    expect(l.lugarFotos).toBe(0);
  });
});

describe('devolución al salir', () => {
  it('solo quien hace la visita la abre, y al guardarla sale de pendientes', async () => {
    const id = await visita(agente.id, new Date(Date.now() - 2 * HORA));
    await expect(visitaPropia(uOtro, id)).rejects.toMatchObject({ estado: 404 });
    const v = await visitaPropia(uAgente, id);
    expect(v.visita.persona.nombre).toBe(`Ana ${marca}`);
    expect(v.llaves[0]).toMatchObject({ laTengo: true });
    const r = await agente.nav.pedir(visitaRuta.PATCH as never, `/api/v1/visitas/${id}`, { metodo: 'PATCH', cuerpo: { accion: 'resultado', estado: 'realizada', interes: 4, notaInterna: null, devolucion: null }, ...p(id) });
    expect(r.estado).toBe(200);
    expect((await visitaPropia(uAgente, id)).visita).toMatchObject({ estado: 'realizada', interes: 4 });
  });
});

describe('ficha para la calle', () => {
  it('quien la captó la ve completa', async () => {
    const f = await fichaCalle(uAgente, propiedad.id);
    expect(f).toMatchObject({ completa: true, propiedad: { codigo: propiedad.codigo, calle: 'Calle Siete' }, fotos: [] });
  });

  it('otra persona del equipo la ve solo si tiene una visita ahí, sin enlace a la ficha del panel', async () => {
    const tercero = await usuario(await sesionCon('agente'));
    await expect(fichaCalle(tercero, propiedad.id)).rejects.toMatchObject({ estado: 404 });
    await visita(tercero.id, enDia(-30, '10:00'), 'realizada');
    await expect(fichaCalle(tercero, propiedad.id)).rejects.toMatchObject({ estado: 404 });
    await visita(tercero.id, enDia(8, '10:00'), 'cancelada');
    await expect(fichaCalle(tercero, propiedad.id)).rejects.toMatchObject({ estado: 404 });
    await visita(tercero.id, enDia(9, '10:00'));
    expect(await fichaCalle(tercero, propiedad.id)).toMatchObject({ completa: false, lugar: { lugarFotos: 0 } });
  });
});

describe('instalación', () => {
  it('manifiesto, ícono y service worker salen sin sesión y sin quedar viejos', async () => {
    const m = await manifiestoRuta.GET();
    expect(m.headers.get('content-type')).toContain('application/manifest+json');
    expect((await m.json()).start_url).toBe('/hoy');
    const s = await sw.GET();
    expect(s.headers.get('content-type')).toContain('javascript');
    expect(s.headers.get('cache-control')).toContain('no-store');
    const icono = (tamano: string) => iconoRuta.GET(new Request('http://localhost/'), { params: Promise.resolve({ tamano }) });
    expect((await icono('192')).headers.get('content-type')).toBe('image/png');
    expect((await icono('9999')).status).toBe(404);
    expect((await icono('toString')).status).toBe(404);
  });
});
