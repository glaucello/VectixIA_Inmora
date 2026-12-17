'use client';

import { useSyncExternalStore } from 'react';
import { api } from '@/lib/api';

// Favoritos del visitante en el navegador: se piden una sola vez por página y los comparten todos los
// corazones (tarjetas, mapa, ficha). Sin sesión, la API responde sesion: false.

export interface EstadoFavoritos {
  cargado: boolean;
  sesion: boolean;
  ids: ReadonlySet<number>;
}

const INICIAL: EstadoFavoritos = { cargado: false, sesion: false, ids: new Set() };
let estado = INICIAL;
let pedido: Promise<void> | null = null;
const oyentes = new Set<() => void>();

function fijar(e: EstadoFavoritos) {
  estado = e;
  for (const o of oyentes) o();
}

function cargar() {
  pedido ??= api<{ sesion: boolean; ids: number[] }>('/api/v1/portal/favoritos', { sinRenovar: true })
    .then((r) => fijar({ cargado: true, sesion: r.sesion, ids: new Set(r.ids) }))
    .catch(() => fijar({ cargado: true, sesion: false, ids: new Set() }));
}

function suscribir(o: () => void) {
  oyentes.add(o);
  cargar();
  return () => oyentes.delete(o);
}

export const useFavoritos = () => useSyncExternalStore(suscribir, () => estado, () => INICIAL);

/** Cambio optimista: se ve al instante y se deshace si la API falla. */
export async function alternarFavorito(id: number): Promise<void> {
  const antes = estado;
  const ids = new Set(antes.ids);
  const guardar = !ids.has(id);
  if (guardar) ids.add(id);
  else ids.delete(id);
  fijar({ ...antes, ids });
  try {
    await api(`/api/v1/portal/favoritos/${id}`, guardar ? { method: 'PUT', body: '{}', sinRenovar: true } : { method: 'DELETE', sinRenovar: true });
  } catch (e) {
    fijar(antes);
    throw e;
  }
}

/** Para "Ingresar" y volver a la misma página después. */
export const urlIngresar = () => `/portal/ingresar?siguiente=${encodeURIComponent(window.location.pathname + window.location.search)}`;
