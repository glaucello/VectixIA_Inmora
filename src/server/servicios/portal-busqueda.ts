import 'server-only';
import { createHmac } from 'node:crypto';
import { fechaAr } from '@/dominio/agenda';
import { POR_PAGINA_PORTAL, precioCorto, slugFicha, type FichaPortal, type FiltrosPortal, type PuntoMapa, type TarjetaPortal } from '@/dominio/portal-busqueda';
import { precioTexto } from '@/dominio/propiedades';
import { config } from '../config';
import { pool } from '../db';
import * as cotizaciones from '../repos/cotizaciones';
import * as inmobiliaria from '../repos/inmobiliaria';
import * as repo from '../repos/portal-busqueda';
import * as ubicacionesRepo from '../repos/ubicaciones';
import type { Contexto } from './auth';
import { ErrorApp } from './errores';

// Portal público (M1): búsqueda, mapa, ficha y eventos. Todo sin sesión y sin datos privados:
// la dirección exacta, el propietario y el captador nunca salen de acá.

export interface Resultados {
  filas: TarjetaPortal[];
  total: number;
  pagina: number;
  paginas: number;
}

export async function buscar(f: FiltrosPortal): Promise<Resultados> {
  const db = pool();
  // Hay avisos en pesos y en dólares: para ordenar por precio se comparan con el MEP vigente.
  const porPrecio = f.orden === 'precio_asc' || f.orden === 'precio_desc';
  const mep = porPrecio ? ((await cotizaciones.vigente(db, fechaAr(new Date())))?.tasa ?? null) : null;
  const r = await repo.buscar(db, f, mep);
  return { ...r, pagina: f.pagina ?? 1, paginas: Math.max(1, Math.ceil(r.total / POR_PAGINA_PORTAL)) };
}

export interface ColeccionMapa {
  type: 'FeatureCollection';
  features: { type: 'Feature'; geometry: { type: 'Point'; coordinates: [number, number] }; properties: PuntoMapa }[];
}

/** GeoJSON para MapLibre (coordenadas en orden longitud, latitud). */
export async function mapa(f: FiltrosPortal): Promise<ColeccionMapa> {
  const r = await repo.puntos(pool(), f);
  return {
    type: 'FeatureCollection',
    features: r.map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      properties: { id: p.id, slug: slugFicha(p.codigo, p.titulo), titulo: p.titulo, precio: p.operacion ? precioTexto(p.operacion) : 'Consultar', corto: precioCorto(p.operacion), foto: p.foto },
    })),
  };
}

export const ficha = (codigo: string): Promise<FichaPortal | null> => repo.ficha(pool(), codigo);
export const publicadas = () => repo.publicadas(pool());
export const opcionesFiltros = () => repo.opcionesFiltros(pool());
export const nombreUbicacion = (id: number) => repo.nombreUbicacion(pool(), id);
export const contacto = () => inmobiliaria.datos(pool());
/** Corredor que figura en el pie del portal. */
export const matriculado = () => inmobiliaria.matriculadoPrincipal(pool());

export async function ubicaciones(q: string, todas = false) {
  const t = q.trim();
  if (t.length < 2) return [];
  // "Publicá tu propiedad": cualquier barrio o localidad activa, haya o no propiedades publicadas.
  if (todas) {
    const r = await ubicacionesRepo.buscar(pool(), t.slice(0, 60), { soloActivas: true, limite: 8 });
    return r.filter((u) => u.tipo !== 'provincia').map((u) => ({ id: u.id, ruta: u.ruta, tipo: u.tipo, cantidad: null }));
  }
  return repo.ubicacionesConOferta(pool(), t.slice(0, 60));
}

/** Clave del mapa (pública por naturaleza: el navegador la usa; se restringe por dominio en MapTiler). */
export const claveMapa = () => config().MAPTILER_KEY ?? null;

// ── Eventos ───────────────────────────────────────────────────────────────────

/** Los que puede informar el navegador; la descarga del PDF la registra el servidor. */
export const TIPOS_EVENTO = ['vista_ficha', 'clic_whatsapp', 'clic_telefono', 'compartir'] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|headless|lighthouse|curl|wget|python|httpclient/i;

/**
 * Visitante anónimo: hash del día (de Argentina) + IP + navegador con un secreto. Sirve para no contar
 * dos veces la misma vista en el día; no se guarda la IP ni se puede seguir a alguien de un día al otro.
 */
export function visitanteAnonimo(ctx: Contexto, dia = fechaAr(new Date())): string {
  return createHmac('sha256', config().JWT_REFRESH_SECRET)
    .update(`${dia}|${ctx.ip ?? ''}|${ctx.agente ?? ''}`)
    .digest('hex')
    .slice(0, 32);
}

export async function registrarEvento(tipo: TipoEvento | 'descarga_pdf', propiedadId: number, ctx: Contexto, origen: string | null): Promise<void> {
  if (!(await repo.propiedadPublicadaId(pool(), propiedadId))) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad.');
  const hoy = fechaAr(new Date());
  await repo.registrarEvento(pool(), {
    desde: new Date(`${hoy}T00:00:00-03:00`),
    tipo,
    propiedadId,
    visitante: visitanteAnonimo(ctx),
    origen: origen?.replace(/[^\w.-]/g, '').slice(0, 60) || null,
    esBot: !ctx.agente || BOT.test(ctx.agente),
  });
}
