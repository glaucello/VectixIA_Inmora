import 'server-only';
import { enArgentina, leerArgentinaDatos, leerCriptoYa, leerDolarApi, NOMBRE_FUENTE, tocaActualizar, type Cotizacion, type LecturaMep } from '@/dominio/cotizaciones';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as notificaciones from '../repos/notificaciones';
import * as repo from '../repos/cotizaciones';
import { exigir } from './acceso';
import { encolar, type Manejador } from './cola';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Dólar MEP para los reportes en USD. Fuentes comunitarias sin garantía de servicio: DolarAPI
// (principal), ArgentinaDatos (respaldo e histórico) y CriptoYa (segundo respaldo). Si fallan las
// tres, rige la última cotización y se avisa a quien edita los maestros. La corrección manual
// siempre está disponible. Solo se piden datos públicos: no se manda nada de la inmobiliaria.

export type Traer = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<Response>;

const URL_DOLARAPI = 'https://dolarapi.com/v1/dolares/bolsa';
const URL_ARGENTINADATOS = 'https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa';
const URL_CRIPTOYA = 'https://criptoya.com/api/dolar';
const ESPERA_MS = 10_000;

async function pedirJson(traer: Traer, url: string): Promise<unknown> {
  const r = await traer(url, { signal: AbortSignal.timeout(ESPERA_MS), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`respondió ${r.status}`);
  return r.json();
}

const ultima = (l: LecturaMep[]) => l[l.length - 1]!;

const FUENTES: { nombre: string; leer: (traer: Traer) => Promise<LecturaMep> }[] = [
  { nombre: 'dolarapi', leer: async (t) => leerDolarApi(await pedirJson(t, URL_DOLARAPI)) },
  { nombre: 'argentinadatos', leer: async (t) => ultima(leerArgentinaDatos(await pedirJson(t, URL_ARGENTINADATOS))) },
  { nombre: 'criptoya', leer: async (t) => leerCriptoYa(await pedirJson(t, URL_CRIPTOYA)) },
];

/** Prueba las fuentes en orden; la primera que responde bien gana. */
export async function leerMep(traer: Traer = fetch): Promise<{ lectura: LecturaMep | null; errores: string[] }> {
  const errores: string[] = [];
  for (const f of FUENTES) {
    try {
      return { lectura: await f.leer(traer), errores };
    } catch (e) {
      errores.push(`${NOMBRE_FUENTE[f.nombre]}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { lectura: null, errores };
}

export interface ResultadoActualizacion {
  lectura: LecturaMep;
  historico: number;
  errores: string[];
}

/**
 * Trae el MEP del día y lo guarda. La primera vez (sin cotizaciones automáticas) carga además el
 * histórico de ArgentinaDatos, para que los reportes de meses anteriores tengan con qué convertir.
 */
export async function actualizarMep(traer: Traer = fetch): Promise<ResultadoActualizacion> {
  let historico = 0;
  if ((await repo.cantidadAutomaticas(pool())) === 0) {
    try {
      const todo = leerArgentinaDatos(await pedirJson(traer, URL_ARGENTINADATOS));
      historico = await enTransaccion((cx) => repo.guardarHistorico(cx, todo));
    } catch {
      // Sin histórico se sigue igual: se reintenta la próxima vez (todavía no habrá automáticas).
    }
  }
  const { lectura, errores } = await leerMep(traer);
  if (!lectura) throw new Error(`No respondió ninguna fuente. ${errores.join(' · ')}`.slice(0, 480));
  await repo.guardarAutomatica(pool(), lectura);
  return { lectura, historico, errores };
}

/** Trabajo de la cola: si fallan todos los intentos, avisa a quienes pueden cargar la cotización a mano. */
export const manejadorMep: Manejador = {
  async ejecutar(_carga, t) {
    try {
      await actualizarMep();
    } catch (e) {
      if (t.ultimo) {
        const hoy = enArgentina(new Date()).fecha;
        await notificaciones.paraPermiso(pool(), 'maestros.editar', {
          tipo: 'cotizacion.sin_datos',
          titulo: 'No se pudo actualizar el dólar MEP',
          cuerpo: `Ninguna fuente respondió (${hoy}). Los reportes usan la última cotización; podés cargarla a mano en Maestros › Dólar.`,
          enlace: '/maestros?pestana=dolar',
        });
      }
      throw e;
    }
  },
};

/** Lo llama el worker cada minuto: en días hábiles, pasadas las 18:30, encola la actualización (una por día). */
export async function programarMep(ahora = new Date()): Promise<boolean> {
  const sinDatos = (await repo.cantidadAutomaticas(pool())) === 0;
  if (!sinDatos && !tocaActualizar(ahora)) return false;
  // Instalación nueva: se carga apenas arranca el worker, sin esperar a las 18:30.
  const clave = tocaActualizar(ahora) ? `mep-${enArgentina(ahora).fecha}` : 'mep-inicial';
  await encolar(pool(), { tipo: 'cotizacion.mep', carga: {}, clave, maxIntentos: 4, prioridad: 7 });
  return true;
}

// ── Pantalla ──────────────────────────────────────────────────────────────────

export async function resumen(): Promise<{ vigente: Cotizacion | null; ultimas: Cotizacion[] }> {
  const db = pool();
  const hoy = enArgentina(new Date()).fecha;
  const [vigente, ultimas] = await Promise.all([repo.vigente(db, hoy), repo.ultimas(db, 30)]);
  return { vigente, ultimas };
}

export async function cargarManual(u: Usuario, d: { fecha: string; tasa: number }, ip: string | null): Promise<void> {
  exigir(u, 'maestros.editar');
  if (d.fecha > enArgentina(new Date()).fecha) throw new ErrorApp(400, 'fecha_futura', 'La fecha no puede ser posterior a hoy.');
  await enTransaccion(async (cx) => {
    const antes = await repo.manualDelDia(cx, d.fecha);
    await repo.guardarManual(cx, { ...d, usuarioId: u.id });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'cotizaciones.manual', entidad: 'tipos_cambio', antes, despues: d, ip });
  });
}

export async function quitarManual(u: Usuario, fecha: string, ip: string | null): Promise<void> {
  exigir(u, 'maestros.editar');
  await enTransaccion(async (cx) => {
    const antes = await repo.manualDelDia(cx, fecha);
    if (!antes || !(await repo.quitarManual(cx, fecha))) throw new ErrorApp(404, 'no_encontrado', 'Ese día no tiene una cotización manual.');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'cotizaciones.manual_quitada', entidad: 'tipos_cambio', antes: { fecha, ...antes }, ip });
  });
}

/** Botón "Actualizar ahora": consulta las fuentes en el momento. */
export async function actualizarAhora(u: Usuario, ip: string | null, traer: Traer = fetch): Promise<ResultadoActualizacion> {
  exigir(u, 'maestros.editar');
  try {
    const r = await actualizarMep(traer);
    await auditoria.registrar(pool(), { usuarioId: u.id, accion: 'cotizaciones.actualizada', entidad: 'tipos_cambio', despues: r.lectura, detalle: { fuente: r.lectura.fuente, historico: r.historico, errores: r.errores }, ip });
    return r;
  } catch (e) {
    throw new ErrorApp(502, 'sin_fuentes', e instanceof Error ? e.message : 'No respondió ninguna fuente.');
  }
}
