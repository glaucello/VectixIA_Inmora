import 'server-only';
import { enArgentina } from '@/dominio/cotizaciones';
import { entra, evaluar } from '@/dominio/matching';
import { tienePermiso } from '@/dominio/permisos';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import { vigente } from '../repos/cotizaciones';
import { notificar } from '../repos/llaves';
import * as repo from '../repos/matching';
import type { Ejecutor } from '../repos/tipos';
import { encolar, ErrorDefinitivo, type Manejador } from './cola';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Matching explicable (Fase 3, bloque 2). Cruza lo que busca cada interesado con la cartera publicada.
// - Al guardar "Qué busca" se calcula en el momento contra todas las publicadas (sin aviso: quien la
//   cargó está mirando la ficha).
// - Al publicar una propiedad, editarla o bajarle el precio se encola un trabajo: el worker la cruza
//   con todas las búsquedas vigentes y avisa en la campana al responsable de cada oportunidad. Un aviso
//   por responsable y por propiedad (si coincide con varias búsquedas suyas, van juntas).
// - Las búsquedas de antes de este bloque las calcula el worker de a poco.
// El correo al interesado no sale solo: el agente le manda las que elija con "Enviar propiedades".

export type Disparador = 'publicacion' | 'baja_precio' | 'nueva_busqueda' | 'recalculo';

async function mepDelDia(ex: Ejecutor): Promise<number | null> {
  return (await vigente(ex, enArgentina(new Date()).fecha))?.tasa ?? null;
}

/** Encola el cruce de una propiedad con las búsquedas (dentro de la transacción que la cambia). */
export async function programar(cx: Ejecutor, propiedadId: number, disparador: Exclude<Disparador, 'nueva_busqueda'>): Promise<void> {
  await encolar(cx, { tipo: 'matching.propiedad', carga: { propiedadId, disparador, desde: new Date().toISOString() }, prioridad: 6, maxIntentos: 3 });
}

/** Cruza una búsqueda con todas las publicadas. Las nuevas quedan como avisadas (no van a la campana). */
export async function calcularBusqueda(cx: Ejecutor, busquedaId: number): Promise<number> {
  const b = (await repo.busquedas(cx, [busquedaId])).get(busquedaId);
  if (!b) {
    await repo.quitarDeBusqueda(cx, busquedaId, []);
    return 0;
  }
  const mep = await mepDelDia(cx);
  const siguen: number[] = [];
  for (const [propiedadId, p] of await repo.propiedades(cx)) {
    const e = evaluar(p, b, mep);
    if (!entra(e)) continue;
    siguen.push(propiedadId);
    await repo.guardar(cx, { propiedadId, busquedaId, disparador: 'nueva_busqueda', puntaje: e.puntaje, detalle: e.detalle, avisada: true });
  }
  await repo.quitarDeBusqueda(cx, busquedaId, siguen);
  await repo.marcarCalculada(cx, busquedaId);
  return siguen.length;
}

/** Cruza una propiedad con todas las búsquedas vigentes y avisa a los responsables. Devuelve cuántos avisos. */
export async function calcularPropiedad(propiedadId: number, disparador: Exclude<Disparador, 'nueva_busqueda'>, desde: Date): Promise<number> {
  return enTransaccion(async (cx) => {
    const p = (await repo.propiedades(cx, [propiedadId])).get(propiedadId);
    if (!p) return 0; // ya no está publicada: sus coincidencias dejan de mostrarse solas
    const mep = await mepDelDia(cx);
    const siguen: number[] = [];
    for (const [busquedaId, b] of await repo.busquedas(cx)) {
      const e = evaluar(p, b, mep);
      if (!entra(e)) continue;
      siguen.push(busquedaId);
      await repo.guardar(cx, { propiedadId, busquedaId, disparador, puntaje: e.puntaje, detalle: e.detalle, avisada: false });
    }
    await repo.quitarDePropiedad(cx, propiedadId, siguen);

    const avisar = await repo.paraAvisar(cx, propiedadId, disparador === 'baja_precio' ? desde : null);
    const porResponsable = new Map<number, repo.ParaAvisar[]>();
    for (const a of avisar) porResponsable.set(a.responsableId, [...(porResponsable.get(a.responsableId) ?? []), a]);
    const bajo = disparador === 'baja_precio';
    for (const [responsableId, lista] of porResponsable) {
      const [primera] = lista as [repo.ParaAvisar, ...repo.ParaAvisar[]];
      const nombres = lista.slice(0, 3).map((a) => `${a.persona} (${a.puntaje} %)`);
      const resto = lista.length - nombres.length;
      await notificar(cx, [responsableId], {
        tipo: bajo ? 'matching.baja_precio' : 'matching.coincidencia',
        titulo:
          lista.length === 1
            ? `${primera.codigo} ${bajo ? 'bajó de precio y ' : ''}coincide con lo que busca ${primera.persona}`
            : `${primera.codigo} ${bajo ? 'bajó de precio y ' : ''}coincide con ${lista.length} búsquedas tuyas`,
        cuerpo: lista.length === 1 ? `${primera.puntaje} % de coincidencia. Mirá el detalle y mandásela desde su ficha.` : `${nombres.join(', ')}${resto ? ` y ${resto} más` : ''}.`,
        enlace: `/personas/${primera.personaId}#op-${primera.oportunidadId}`,
      });
    }
    await repo.marcarAvisadas(
      cx,
      avisar.map((a) => a.id),
    );
    return porResponsable.size;
  });
}

export const manejadorMatching: Manejador = {
  ejecutar: async (carga) => {
    const c = carga as { propiedadId?: unknown; disparador?: unknown; desde?: unknown };
    const id = Number(c.propiedadId);
    const disparador = c.disparador;
    if (!Number.isInteger(id) || id <= 0 || (disparador !== 'publicacion' && disparador !== 'baja_precio' && disparador !== 'recalculo')) {
      throw new ErrorDefinitivo('Carga de matching inválida');
    }
    const desde = typeof c.desde === 'string' && !Number.isNaN(Date.parse(c.desde)) ? new Date(c.desde) : new Date();
    await calcularPropiedad(id, disparador, desde);
  },
};

/** Worker: calcula de a pocas las búsquedas que nunca se calcularon. Devuelve cuántas. */
export async function calcularPendientes(limite = 20): Promise<number> {
  const ids = await repo.sinCalcular(pool(), limite);
  for (const id of ids) await enTransaccion((cx) => calcularBusqueda(cx, id));
  return ids.length;
}

/** Coincidencias de oportunidades ya verificadas (las calcula si la búsqueda nunca se calculó). */
export async function deOportunidades(oportunidadIds: number[]): Promise<Map<number, repo.CoincidenciaPropiedad[]>> {
  const db = pool();
  for (const id of oportunidadIds) {
    const b = await repo.busquedaDe(db, id);
    if (b && !b.calculada) await enTransaccion((cx) => calcularBusqueda(cx, b.id));
  }
  return repo.deOportunidades(db, oportunidadIds);
}

/** Descartar una propiedad sugerida (deja de mostrarse y de avisarse) o volver a mostrarla. */
export async function descartar(u: Usuario, oportunidadId: number, propiedadId: number, descartada: boolean, ip: string | null): Promise<void> {
  // Import diferido: oportunidades usa este módulo al guardar "Qué busca".
  const { conAcceso } = await import('./oportunidades');
  await enTransaccion(async (cx) => {
    await conAcceso(cx, u, oportunidadId, 'oportunidades.editar', true);
    if (!(await repo.cambiarEstado(cx, oportunidadId, propiedadId, descartada ? 'descartada' : 'notificada'))) {
      throw new ErrorApp(404, 'no_encontrada', 'Esa propiedad ya no coincide con lo que busca.');
    }
    await auditoria.registrar(cx, {
      usuarioId: u.id,
      accion: descartada ? 'oportunidades.coincidencia_descartada' : 'oportunidades.coincidencia_restaurada',
      entidad: 'oportunidades',
      entidadId: oportunidadId,
      despues: { propiedadId },
      ip,
    });
  });
}

/**
 * Interesados cuya búsqueda coincide con la propiedad, de las oportunidades que quien mira puede ver.
 * Null si no ve oportunidades (la ficha no muestra la sección).
 */
export async function interesados(u: Usuario, propiedadId: number): Promise<repo.Interesado[] | null> {
  exigir(u, 'propiedades.ver');
  // Imports diferidos: propiedades y oportunidades usan este módulo.
  const [{ exigirAcceso }, { alcance: alcanceOportunidades }] = await Promise.all([import('./propiedades'), import('./oportunidades')]);
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  if (!tienePermiso(u, 'oportunidades.ver')) return null;
  return repo.interesados(db, propiedadId, await alcanceOportunidades(db, u, 'oportunidades.ver'));
}
