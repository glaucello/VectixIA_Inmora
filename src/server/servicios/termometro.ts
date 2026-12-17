import 'server-only';
import { enArgentina } from '@/dominio/cotizaciones';
import { sumarDias } from '@/dominio/estadisticas';
import type { Operacion } from '@/dominio/propiedades';
import {
  comparar,
  DIAS_ENTRE_AVISOS,
  diagnosticar,
  ESTADOS_ALERTA,
  explicacion,
  NOMBRE_TERMOMETRO,
  PARAM_TERMOMETRO,
  sugerencias,
  UMBRALES_POR_DEFECTO,
  type Actividad,
  type Comparacion,
  type EstadoTermometro,
  type Umbrales,
} from '@/dominio/termometro';
import { enTransaccion, pool } from '../db';
import { notificar } from '../repos/crm';
import * as parametros from '../repos/parametros';
import * as repo from '../repos/termometro';
import type { Ejecutor } from '../repos/tipos';
import { alcance, exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// Termómetro de la cartera: el worker diagnostica cada día las publicadas y avisa al responsable cuando
// una entra en alerta; la ficha lo calcula en el momento, con la comparación de precio por m².

const hoyAr = (ahora: Date) => enArgentina(ahora).fecha;
const DIA_MS = 86_400_000;
const diasDesde = (d: Date, ahora: Date) => Math.max(0, Math.floor((ahora.getTime() - d.getTime()) / DIA_MS));

export async function umbrales(ex: Ejecutor = pool()): Promise<Umbrales> {
  const [dias, vistasPorConsulta] = await Promise.all([
    parametros.leer(ex, PARAM_TERMOMETRO.dias, UMBRALES_POR_DEFECTO.dias),
    parametros.leer(ex, PARAM_TERMOMETRO.vistasPorConsulta, UMBRALES_POR_DEFECTO.vistasPorConsulta),
  ]);
  // Un valor absurdo en la tabla no rompe el diagnóstico: se acota.
  return { dias: Math.min(365, Math.max(7, Math.trunc(dias))), vistasPorConsulta: Math.min(10_000, Math.max(10, Math.trunc(vistasPorConsulta))) };
}

const ventana = (u: Umbrales, ahora: Date) => {
  const hasta = hoyAr(ahora);
  return { desde: sumarDias(hasta, -(u.dias - 1)), hasta };
};

const actividadDe = (a: repo.ActividadPropiedad, ahora: Date): Actividad => ({ vistas: a.vistas, consultas: a.consultas, visitas: a.visitas, diasPublicada: diasDesde(a.publicadaEn, ahora) });

/**
 * Rehace el termómetro de todas las publicadas. Un cambio de estado reinicia el "desde". Al entrar en
 * alerta avisa a quien la atiende, salvo que ya le haya avisado lo mismo hace menos de DIAS_ENTRE_AVISOS.
 * Devuelve cuántos avisos mandó.
 */
export async function recalcular(ahora = new Date()): Promise<number> {
  const db = pool();
  const u = await umbrales(db);
  const { desde, hasta } = ventana(u, ahora);
  const [lista, antes] = await Promise.all([repo.actividad(db, desde, hasta), repo.guardados(db)]);
  let avisos = 0;
  for (const p of lista) {
    const act = actividadDe(p, ahora);
    const estado = diagnosticar(act, u);
    const previo = antes.get(p.id);
    await enTransaccion(async (cx) => {
      await repo.guardar(cx, { propiedadId: p.id, estado, desde: previo && previo.estado === estado ? previo.desde : hasta, vistas: p.vistas, consultas: p.consultas, visitas: p.visitas });
      if (!ESTADOS_ALERTA.includes(estado) || !p.destinos.length) return;
      const reciente = previo?.avisoEstado === estado && previo.avisoEn !== null && ahora.getTime() - previo.avisoEn.getTime() < DIAS_ENTRE_AVISOS * DIA_MS;
      if (reciente) return;
      await notificar(cx, p.destinos, {
        tipo: 'termometro',
        titulo: `${p.codigo}: ${NOMBRE_TERMOMETRO[estado].toLowerCase()}`,
        cuerpo: `${explicacion(estado, act, u)} Mirá el termómetro en la ficha para ver qué hacer.`,
        enlace: `/propiedades/${p.id}#termometro`,
      });
      await repo.marcarAviso(cx, p.id, estado);
      avisos++;
    });
  }
  await repo.borrarSalvo(db, lista.map((p) => p.id));
  return avisos;
}

export interface Termometro {
  /** null si no está publicada: solo se muestra la comparación de precio. */
  estado: EstadoTermometro | null;
  explicacion: string | null;
  actividad: Actividad | null;
  umbrales: Umbrales;
  comparaciones: Comparacion[];
  /** Operaciones con precio que no se pudieron comparar (sin superficie o sin parecidas suficientes). */
  sinComparar: { operacion: Operacion; motivo: 'superficie' | 'pocas' }[];
  diasDesdeCambioPrecio: number | null;
  sugerencias: string[];
}

/** El termómetro de una propiedad, calculado en el momento, para la ficha del equipo. */
export async function termometroDe(u: Usuario, propiedadId: number, ahora = new Date()): Promise<Termometro> {
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  const um = await umbrales(db);
  const { desde, hasta } = ventana(um, ahora);
  const [[act], ops] = await Promise.all([repo.actividad(db, desde, hasta, propiedadId), repo.operacionesDe(db, propiedadId)]);
  const actividad = act ? actividadDe(act, ahora) : null;
  const estado = actividad ? diagnosticar(actividad, um) : null;

  const comparaciones: Comparacion[] = [];
  const sinComparar: Termometro['sinComparar'] = [];
  for (const o of ops) {
    if (!o.supCubierta) {
      sinComparar.push({ operacion: o.operacion, motivo: 'superficie' });
      continue;
    }
    const c = comparar(o, await repo.comparablesM2(db, propiedadId, o));
    if (c) comparaciones.push(c);
    else sinComparar.push({ operacion: o.operacion, motivo: 'pocas' });
  }
  const ultimo = ops.map((o) => o.cambioEn).filter((d): d is Date => d !== null).sort((a, b) => b.getTime() - a.getTime())[0];
  const diasDesdeCambioPrecio = ultimo ? diasDesde(ultimo, ahora) : null;
  return {
    estado,
    explicacion: estado && actividad ? explicacion(estado, actividad, um) : null,
    actividad,
    umbrales: um,
    comparaciones,
    sinComparar,
    diasDesdeCambioPrecio,
    sugerencias: sugerencias(estado, comparaciones, diasDesdeCambioPrecio),
  };
}

/** "Para revisar" del panel: las publicadas en alerta que le tocan a quien mira. */
export async function paraRevisar(u: Usuario, limite = 8): Promise<{ filas: repo.FilaRevisar[]; total: number; dias: number }> {
  const db = pool();
  const [a, um] = await Promise.all([alcance(db, u, 'propiedades.ver'), umbrales(db)]);
  return { ...(await repo.paraRevisar(db, a, ESTADOS_ALERTA, limite)), dias: um.dias };
}
