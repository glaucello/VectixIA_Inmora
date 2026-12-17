// Fase 3, bloque 6: termómetro de la cartera. Diagnóstico diario de las publicadas con aviso al
// responsable (una vez), "Para revisar" según el alcance de cada uno y la comparación de precio por m².
import { beforeAll, describe, expect, it } from 'vitest';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import { fechaAr } from '@/dominio/agenda';
import { sumarDias } from '@/dominio/estadisticas';
import { COOKIE_ACCESO } from '@/server/seguridad/cookies';
import { sesionDesdeToken, type Usuario } from '@/server/servicios/sesion';
import { paraRevisar, recalcular, termometroDe } from '@/server/servicios/termometro';
import { consulta, sesionCon } from './ayudas';

type H = Parameters<Awaited<ReturnType<typeof sesionCon>>['nav']['pedir']>[0];
let admin: Awaited<ReturnType<typeof sesionCon>>;
let agente: Awaited<ReturnType<typeof sesionCon>>;
let otro: Awaited<ReturnType<typeof sesionCon>>;
let uAdmin: Usuario;
let uAgente: Usuario;
let uOtro: Usuario;
let galpon: number;
let zona: number;
const hoy = () => fechaAr(new Date());

async function publicar(precio: number, sup: number | null, extra: Record<string, unknown> = {}) {
  const r = await admin.nav.pedir(propiedadesRuta.POST as H, '/api/v1/propiedades', {
    cuerpo: { tipoId: galpon, ubicacionId: zona, titulo: `Termómetro ${Date.now().toString(36)}`, calle: 'Calle', altura: '1', supCubierta: sup, supTotal: sup, operaciones: [{ operacion: 'venta', precio, moneda: 'USD', periodo: 'total' }], amenities: [], ...extra },
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.id as number;
  expect((await admin.nav.pedir(estadoRuta.POST as H, `/api/v1/propiedades/${id}/estado`, { cuerpo: { estado: 'activa' }, params: { id: String(id) } })).estado).toBe(200);
  return id;
}

/** Simula lo que consolidó el worker: n días de vistas y consultas, y una publicación vieja. */
async function historia(id: number, d: { dias: number; vistasPorDia: number; consultas: number; publicadaHace: number }) {
  await consulta('UPDATE propiedades SET publicada_en = UTC_TIMESTAMP(3) - INTERVAL ? DAY WHERE id = ?', [d.publicadaHace, id]);
  await consulta('DELETE FROM propiedad_estadisticas_diarias WHERE propiedad_id = ?', [id]);
  for (let i = 0; i < d.dias; i++) {
    await consulta('INSERT INTO propiedad_estadisticas_diarias (propiedad_id, fecha, vistas, visitantes, consultas) VALUES (?, ?, ?, ?, ?)', [id, sumarDias(hoy(), -i), d.vistasPorDia, d.vistasPorDia, i < d.consultas ? 1 : 0]);
  }
}

const avisos = async (usuarioId: number, id: number) =>
  (await consulta<{ titulo: string }>("SELECT titulo FROM notificaciones WHERE usuario_id = ? AND tipo = 'termometro' AND enlace = ?", [usuarioId, `/propiedades/${id}#termometro`])).length;

beforeAll(async () => {
  [admin, agente, otro] = await Promise.all([sesionCon('admin'), sesionCon('agente'), sesionCon('agente')]);
  const us = await Promise.all([admin, agente, otro].map(async (s) => (await sesionDesdeToken(s.nav.cookies.get(COOKIE_ACCESO)))!));
  [uAdmin, uAgente, uOtro] = [us[0]!, us[1]!, us[2]!];
  galpon = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'galpon'"))[0]!.id;
  zona = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE tipo = 'localidad' AND nombre = 'Ushuaia' LIMIT 1"))[0]!.id;
});

describe('termómetro', () => {
  let cara: number;
  let tranquila: number;

  beforeAll(async () => {
    // Cuatro parecidas a USD 1.800, 2.000, 2.200 y 2.400 el m²; la mediana es 2.100.
    for (const precio of [180_000, 200_000, 220_000, 240_000]) await publicar(precio, 100);
    cara = await publicar(300_000, 100, { responsableId: agente.id });
    tranquila = await publicar(210_000, 100, { responsableId: agente.id });
    await historia(cara, { dias: 30, vistasPorDia: 10, consultas: 1, publicadaHace: 45 });
    await historia(tranquila, { dias: 30, vistasPorDia: 1, consultas: 0, publicadaHace: 10 });
  });

  it('diagnostica cada día y avisa una sola vez al responsable', async () => {
    await recalcular();
    const fila = async (id: number) => (await consulta<{ estado: string; vistas: number; consultas: number; desde: string }>("SELECT estado, vistas, consultas, DATE_FORMAT(desde, '%Y-%m-%d') AS desde FROM propiedad_termometro WHERE propiedad_id = ?", [id]))[0];
    expect(await fila(cara)).toEqual({ estado: 'miran_no_consultan', vistas: 300, consultas: 1, desde: hoy() });
    expect((await fila(tranquila))!.estado).toBe('nueva');
    expect(await avisos(agente.id, cara)).toBe(1);
    expect(await avisos(agente.id, tranquila)).toBe(0);

    // Otra pasada no repite el aviso ni mueve el "desde".
    await recalcular();
    expect(await avisos(agente.id, cara)).toBe(1);

    // Pasa el tiempo sin consultas: la tranquila queda sin movimiento y ahí sí avisa.
    await historia(tranquila, { dias: 30, vistasPorDia: 1, consultas: 0, publicadaHace: 40 });
    await recalcular();
    expect((await fila(tranquila))!.estado).toBe('sin_movimiento');
    expect(await avisos(agente.id, tranquila)).toBe(1);

    // Si deja de estar publicada, sale del termómetro.
    expect((await admin.nav.pedir(estadoRuta.POST as H, `/api/v1/propiedades/${tranquila}/estado`, { cuerpo: { estado: 'reservada' }, params: { id: String(tranquila) } })).estado).toBe(200);
    await recalcular();
    expect(await fila(tranquila)).toBeUndefined();
  });

  it('"Para revisar" muestra a cada uno lo suyo', async () => {
    const deAgente = await paraRevisar(uAgente, 50);
    expect(deAgente.filas.map((f) => f.id)).toContain(cara);
    expect(deAgente.filas.find((f) => f.id === cara)).toMatchObject({ estado: 'miran_no_consultan', vistas: 300, consultas: 1 });
    expect(deAgente.dias).toBe(30);
    expect((await paraRevisar(uOtro, 50)).filas.map((f) => f.id)).not.toContain(cara);
    expect((await paraRevisar(uAdmin, 200)).filas.map((f) => f.id)).toContain(cara);
  });

  it('compara el precio por m² con las parecidas y propone acercarlo a la mediana', async () => {
    const t = await termometroDe(uAgente, cara);
    expect(t.estado).toBe('miran_no_consultan');
    expect(t.comparaciones).toHaveLength(1);
    // Las cuatro parecidas más la reservada (USD 2.100 el m²): las reservadas también cuentan.
    expect(t.comparaciones[0]).toMatchObject({ operacion: 'venta', precioM2: 3000, cantidad: 5, mediana: 2100, diferenciaPct: 43, lectura: 'arriba', sugerido: 210_000 });
    expect(t.sugerencias[0]).toBe('Está 43 % arriba de la mediana de 5 parecidas. Hablá con el propietario de acercarla a USD 210.000.');
    // Sin acceso a la propiedad no la ve.
    await expect(termometroDe(uOtro, cara)).rejects.toMatchObject({ estado: 404 });
  });

  it('después de cambiar el precio espera antes de sugerir otro', async () => {
    const op = (await consulta<{ id: number }>("SELECT id FROM propiedad_operaciones WHERE propiedad_id = ? AND operacion = 'venta'", [cara]))[0]!.id;
    await consulta("INSERT INTO propiedad_precios_historial (operacion_id, precio_anterior, precio_nuevo, moneda_anterior, moneda_nueva) VALUES (?, 320000, 300000, 'USD', 'USD')", [op]);
    const t = await termometroDe(uAgente, cara);
    expect(t.diasDesdeCambioPrecio).toBe(0);
    expect(t.sugerencias[0]).toMatch(/^El precio cambió hace 0 días/);
  });

  it('sin superficie no compara y lo dice; sin publicar no hay diagnóstico', async () => {
    const r = await admin.nav.pedir(propiedadesRuta.POST as H, '/api/v1/propiedades', {
      cuerpo: { tipoId: galpon, ubicacionId: zona, calle: 'Calle', altura: '2', operaciones: [{ operacion: 'venta', precio: 100000, moneda: 'USD', periodo: 'total' }], amenities: [] },
    });
    expect(r.estado).toBe(201);
    const t = await termometroDe(uAdmin, r.datos.id as number);
    expect(t.estado).toBeNull();
    expect(t.comparaciones).toEqual([]);
    expect(t.sinComparar).toEqual([{ operacion: 'venta', motivo: 'superficie' }]);
  });
});
