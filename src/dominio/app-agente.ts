// App del agente (M4, Fase 2 bloque 9): "Mi día", devolución al salir y ficha para la calle.
// Reglas puras y tipos compartidos por el servidor, las pantallas y las pruebas.
import type { Visita } from './agenda';
import type { EstadoLlave } from './medios';
import type { Propiedad } from './propiedades';
import type { TasacionAgenda } from './tasaciones';

/** Estado de un llavero de la propiedad, con lo que la persona puede registrar desde el celular. */
export interface LlaveDia {
  id: number;
  codigo: string;
  estado: EstadoLlave;
  quien: string | null;
  /** La tiene la persona que mira la pantalla. */
  laTengo: boolean;
  vencida: boolean;
  puede: { retirar: boolean; devolver: boolean };
}

/** A dónde va el botón "Cómo llegar". */
export interface DestinoMapa {
  direccion: string | null;
  zona: string;
  /** Solo si la posición exacta está confirmada: el centro de la zona no sirve para llegar. */
  punto: { lat: number; lon: number } | null;
}

export interface PropiedadDia {
  id: number;
  destino: DestinoMapa;
  llaves: LlaveDia[];
  /** Fotos que todavía se pueden sumar (0 si no puede editar la propiedad). */
  lugarFotos: number;
}

export interface MiDia {
  fecha: string;
  visitas: (Visita & { lugar: PropiedadDia })[];
  tasaciones: (TasacionAgenda & { lugar: PropiedadDia })[];
  /** Visitas propias de días anteriores que siguen sin devolución. */
  pendientes: Visita[];
  puede: { tasaciones: boolean };
}

export interface FichaCalle {
  propiedad: Propiedad;
  lugar: PropiedadDia;
  amenities: string[];
  fotos: { id: number; alt: string; publica: boolean }[];
  /** Puede abrir la ficha completa del panel (si no, la ve porque tiene una visita ahí). */
  completa: boolean;
}

/** Enlace de Google Maps con el recorrido desde donde está la persona (abre la app si la tiene). */
export function urlComoLlegar(d: DestinoMapa): string {
  const destino = d.punto ? `${d.punto.lat},${d.punto.lon}` : [d.direccion, d.zona, 'Argentina'].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`;
}

/**
 * Devolución prevista al retirar la llave desde la visita: 3 horas después de que termina (o de
 * ahora, si la retira más tarde). Si no vuelve a esa hora, el worker avisa.
 */
export function devolucionPrevista(fin: string, ahora: Date): string {
  return new Date(Math.max(new Date(fin).getTime(), ahora.getTime()) + 3 * 3_600_000).toISOString();
}

/** Lo que sigue en el día: lo primero que todavía no terminó. */
export function claveSiguiente(d: Pick<MiDia, 'visitas' | 'tasaciones'>, ahora: Date): string | null {
  const items = [
    ...d.visitas.filter((v) => v.estado === 'solicitada' || v.estado === 'confirmada').map((v) => ({ clave: `v${v.id}`, inicio: v.inicio, fin: v.fin })),
    ...d.tasaciones.filter((t) => t.estado === 'agendada').map((t) => ({ clave: `t${t.id}`, inicio: t.inicio, fin: t.fin })),
  ].sort((a, b) => a.inicio.localeCompare(b.inicio));
  return items.find((x) => new Date(x.fin) > ahora)?.clave ?? null;
}
