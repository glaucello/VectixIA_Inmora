// Agenda de visitas y propiedades enviadas (M4, Fase 2 bloque 7). Reglas puras: las usan el
// servidor, las pantallas y las pruebas. Las fechas se muestran y se eligen en hora argentina
// (UTC−3 todo el año, sin horario de verano) y se guardan en UTC.
import type { TasacionAgenda } from './tasaciones';
import type { TarjetaPortal } from './portal-busqueda';

// ── Hora argentina ───────────────────────────────────────────────────────────

const DESFASE_AR_MS = -3 * 3_600_000;
const DIA_MS = 86_400_000;

/** "2026-12-08" (fecha en la Argentina) de un instante. */
export function fechaAr(d: Date): string {
  return new Date(d.getTime() + DESFASE_AR_MS).toISOString().slice(0, 10);
}
/** "14:30" (hora en la Argentina) de un instante. */
export function horaAr(d: Date): string {
  return new Date(d.getTime() + DESFASE_AR_MS).toISOString().slice(11, 16);
}
/** El instante de una fecha y hora argentinas ("2026-12-08", "14:30"). */
export function instanteAr(fecha: string, hora: string): Date {
  return new Date(`${fecha}T${hora}:00.000-03:00`);
}
/** Minutos desde la medianoche argentina (para ubicar la visita en la grilla). */
export function minutosDelDiaAr(d: Date): number {
  const h = horaAr(d);
  return Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
}
export const esFecha = (s: string | undefined | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Suma días a una fecha "AAAA-MM-DD". */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T12:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}
/** El lunes de la semana de esa fecha. */
export function lunesDe(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(fecha, dia === 0 ? -6 : 1 - dia);
}
/** Los 7 días (lunes a domingo) de la semana que empieza ese lunes. */
export const diasDeSemana = (lunes: string) => Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));

const NOMBRES_DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const NOMBRES_MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
/** "lun 8" */
export function diaCorto(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  return `${NOMBRES_DIA[d.getUTCDay()]} ${d.getUTCDate()}`;
}
/** "8 dic" o "8 dic 2027" si es de otro año que la referencia. */
export function fechaLegible(fecha: string, referencia?: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  const anio = d.getUTCFullYear();
  return `${d.getUTCDate()} ${NOMBRES_MES[d.getUTCMonth()]}${referencia && Number(referencia.slice(0, 4)) !== anio ? ` ${anio}` : ''}`;
}
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** "lunes 8 de diciembre, 14:30": para correos y la página del interesado. */
export function cuandoLargo(d: Date): string {
  const f = new Date(`${fechaAr(d)}T12:00:00Z`);
  return `${DIAS_LARGOS[f.getUTCDay()]} ${f.getUTCDate()} de ${MESES_LARGOS[f.getUTCMonth()]}, ${horaAr(d)}`;
}

// ── Visitas ──────────────────────────────────────────────────────────────────

export const ESTADOS_VISITA = ['solicitada', 'confirmada', 'realizada', 'cancelada', 'ausente'] as const;
export type EstadoVisita = (typeof ESTADOS_VISITA)[number];
export const NOMBRE_ESTADO_VISITA: Record<EstadoVisita, string> = {
  solicitada: 'Sin confirmar',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
  ausente: 'No vino',
};
/** Las que ocupan la agenda del agente (las demás no generan conflicto). */
export const ESTADOS_ACTIVOS: readonly EstadoVisita[] = ['solicitada', 'confirmada'];

export const DURACIONES_VISITA = [30, 45, 60, 90] as const;
export const HORA_MIN_AGENDA = 7;
export const HORA_MAX_AGENDA = 22;

/** Dos franjas [inicio, fin) se pisan. Una que termina justo cuando empieza la otra, no. */
export const seSuperponen = (a: { inicio: Date; fin: Date }, b: { inicio: Date; fin: Date }) => a.inicio < b.fin && b.inicio < a.fin;

/** La visita ya empezó y no tiene resultado: se puede cargar la devolución. */
export const admiteResultado = (v: { estado: EstadoVisita; inicio: string }, ahora = new Date()) => ESTADOS_ACTIVOS.includes(v.estado) && new Date(v.inicio) <= ahora;
/** Terminó y nadie cargó qué pasó: se marca en la agenda y en el panel. */
export const faltaDevolucion = (v: { estado: EstadoVisita; fin: string }, ahora = new Date()) => ESTADOS_ACTIVOS.includes(v.estado) && new Date(v.fin) < ahora;
/** Se puede confirmar, reprogramar o cancelar mientras no tenga resultado. */
export const estaActiva = (v: { estado: EstadoVisita }) => ESTADOS_ACTIVOS.includes(v.estado);

export const NIVELES_INTERES = [1, 2, 3, 4, 5] as const;
export const NOMBRE_INTERES: Record<number, string> = { 1: 'Nada', 2: 'Poco', 3: 'Algo', 4: 'Bastante', 5: 'Mucho' };

export interface Visita {
  id: number;
  inicio: string;
  fin: string;
  estado: EstadoVisita;
  propiedad: { id: number; codigo: string; titulo: string | null; direccion: string | null; zona: string };
  persona: { id: number; nombre: string; telefono: string | null; email: string | null };
  oportunidadId: number | null;
  agente: { id: number; nombre: string };
  confirmadaEn: string | null;
  canceladaPor: 'interesado' | 'equipo' | null;
  motivoCancelacion: string | null;
  interes: number | null;
  notaInterna: string | null;
  devolucionPropietario: string | null;
  puede: { gestionar: boolean };
}

export interface DatosAgenda {
  desde: string;
  hasta: string;
  visitas: Visita[];
  /** Visitas de tasación del equipo (se gestionan en Tasaciones). */
  tasaciones: TasacionAgenda[];
  equipo: { id: number; nombre: string }[];
  motivos: { id: number; nombre: string }[];
  agenteId: number | null;
  duracionMin: number;
  /** tasaciones: si puede abrir la tasación (si no, solo ve el horario ocupado). */
  puede: { verTodos: boolean; paraOtros: boolean; tasaciones: boolean };
}

// ── Propiedades enviadas ─────────────────────────────────────────────────────

export const CANALES_ENVIO = ['email', 'whatsapp', 'enlace'] as const;
export type CanalEnvio = (typeof CANALES_ENVIO)[number];
export const NOMBRE_CANAL_ENVIO: Record<CanalEnvio, string> = { email: 'Correo', whatsapp: 'WhatsApp', enlace: 'Copiar enlace' };

export const REACCIONES = ['sin_respuesta', 'me_interesa', 'no_me_interesa', 'pidio_visita'] as const;
export type Reaccion = (typeof REACCIONES)[number];
/** Las que puede marcar el interesado desde el enlace. */
export const REACCIONES_INTERESADO = ['me_interesa', 'no_me_interesa', 'pidio_visita'] as const satisfies readonly Reaccion[];
export type ReaccionInteresado = (typeof REACCIONES_INTERESADO)[number];
export const NOMBRE_REACCION: Record<Reaccion, string> = {
  sin_respuesta: 'Sin respuesta',
  me_interesa: 'Le interesa',
  no_me_interesa: 'No le interesa',
  pidio_visita: 'Quiere visitarla',
};
export const MAX_POR_SELECCION = 12;

export interface Enviada {
  propiedad: { id: number; codigo: string; titulo: string | null };
  canal: CanalEnvio;
  enviadaEn: string;
  vistaEn: string | null;
  reaccion: Reaccion;
  reaccionEn: string | null;
  enviadaPor: string | null;
}

/** Propiedad publicada que se puede mandar (sugerida por lo que busca o encontrada por código). */
export interface Candidata {
  id: number;
  codigo: string;
  titulo: string;
  ubicacion: string;
  precio: string;
  yaEnviada: boolean;
  /** Puntaje del matching (0 a 100) cuando la sugerencia sale de lo que busca. */
  puntaje?: number;
}

/** Lo que ve el interesado al abrir el enlace (solo datos públicos). */
export interface SeleccionPublica {
  nombre: string;
  agente: string;
  mensaje: string | null;
  enviadaEn: string;
  propiedades: (TarjetaPortal & { reaccion: Reaccion })[];
}

/** Texto de WhatsApp para mandar la selección. */
export function textoWhatsappSeleccion(nombre: string, cantidad: number, enlace: string, mensaje: string | null): string {
  const intro = `Hola ${nombre}! Te comparto ${cantidad === 1 ? 'una propiedad que puede interesarte' : `${cantidad} propiedades que pueden interesarte`}.`;
  return [intro, mensaje?.trim() || null, enlace].filter(Boolean).join('\n\n');
}

/** Lo que ve el interesado desde el enlace de su visita. */
export interface VisitaPublica {
  estado: EstadoVisita;
  cuando: string;
  propiedad: { codigo: string; titulo: string | null; zona: string };
  /** La dirección exacta solo con la visita confirmada. */
  direccion: string | null;
  agente: string;
  nombre: string;
  puedeResponder: boolean;
}
