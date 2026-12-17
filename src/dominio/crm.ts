// CRM (M4, Fase 2 bloque 6): consultas → personas → oportunidades en los embudos de Demanda y
// Captación, asignación automática, ficha 360 y tareas con SLA de primera respuesta.
// Reglas puras: las usan el servidor, la pantalla y las pruebas.
import type { CoincidenciaPropiedad } from './matching';
import type { Enviada, Visita } from './agenda';
import type { Moneda, Operacion } from './propiedades';
import type { TasacionResumen } from './tasaciones';

export const CANALES = ['web', 'whatsapp', 'instagram', 'telefono', 'salon', 'portal_externo', 'email', 'otro'] as const;
export type Canal = (typeof CANALES)[number];
export const NOMBRE_CANAL: Record<Canal, string> = {
  web: 'Sitio web',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  telefono: 'Teléfono',
  salon: 'En la oficina',
  portal_externo: 'Portal externo',
  email: 'Correo',
  otro: 'Otro',
};

export const TIPOS_CONSULTA = ['consulta', 'solicitud_visita', 'tasacion', 'busqueda_activa', 'contacto_general', 'alta_propietario'] as const;
export type TipoConsulta = (typeof TIPOS_CONSULTA)[number];
export const NOMBRE_TIPO_CONSULTA: Record<TipoConsulta, string> = {
  consulta: 'Consulta por una propiedad',
  solicitud_visita: 'Pidió una visita',
  tasacion: 'Pidió una tasación',
  busqueda_activa: 'Busca propiedad',
  contacto_general: 'Contacto general',
  alta_propietario: 'Quiere publicar su propiedad',
};

export const EMBUDOS = ['demanda', 'captacion'] as const;
export type ClaveEmbudo = (typeof EMBUDOS)[number];

/** Qué quiere hacer la persona. Demanda: compra o alquiler. Captación: el propietario vende o alquila. */
export const OPERACIONES_OPORTUNIDAD = ['compra', 'alquiler', 'alquiler_temporario', 'venta', 'alquilar_propiedad'] as const;
export type OperacionOportunidad = (typeof OPERACIONES_OPORTUNIDAD)[number];
export const OPERACIONES_DE: Record<ClaveEmbudo, OperacionOportunidad[]> = {
  demanda: ['compra', 'alquiler', 'alquiler_temporario'],
  captacion: ['venta', 'alquilar_propiedad'],
};
export const NOMBRE_OPERACION_OPORTUNIDAD: Record<OperacionOportunidad, string> = {
  compra: 'Compra',
  alquiler: 'Alquiler',
  alquiler_temporario: 'Alquiler temporario',
  venta: 'Quiere vender',
  alquilar_propiedad: 'Quiere alquilar su propiedad',
};
export const embudoDe = (op: OperacionOportunidad): ClaveEmbudo => (OPERACIONES_DE.captacion.includes(op) ? 'captacion' : 'demanda');

/** La operación de la propiedad que corresponde (para las reglas de asignación y la búsqueda). */
export function operacionPropiedad(op: OperacionOportunidad): Operacion {
  if (op === 'compra' || op === 'venta') return 'venta';
  if (op === 'alquiler_temporario') return 'alquiler_temporario';
  return 'alquiler';
}
/** Al revés: alguien que consulta por una propiedad en venta quiere comprar. */
export function operacionDemanda(op: Operacion): OperacionOportunidad {
  return op === 'venta' ? 'compra' : op;
}

export const RESULTADOS_ETAPA = ['abierta', 'ganada', 'perdida'] as const;
export type ResultadoEtapa = (typeof RESULTADOS_ETAPA)[number];

export interface Etapa {
  id: number;
  clave: string;
  nombre: string;
  orden: number;
  resultado: ResultadoEtapa;
  probabilidad: number | null;
}
export interface Embudo {
  id: number;
  clave: ClaveEmbudo;
  nombre: string;
  etapas: Etapa[];
}

// ── SLA de primera respuesta ─────────────────────────────────────────────────

export type EstadoSla = 'a_tiempo' | 'por_vencer' | 'vencido';
export interface Sla {
  estado: EstadoSla;
  venceEn: string;
}

/**
 * Estado del SLA de una oportunidad que todavía no tuvo primer contacto (null si ya lo tuvo o se cerró).
 * "Por vencer" en el último cuarto del plazo (y como mucho en los últimos 15 minutos).
 */
export function estadoSla(o: { creadoEn: Date; primerContactoEn: Date | null; cerradaEn: Date | null }, minutos: number, ahora = new Date()): Sla | null {
  if (o.primerContactoEn || o.cerradaEn || minutos <= 0) return null;
  const vence = o.creadoEn.getTime() + minutos * 60_000;
  const resta = vence - ahora.getTime();
  const aviso = Math.min(15 * 60_000, (minutos * 60_000) / 4);
  return { estado: resta <= 0 ? 'vencido' : resta <= aviso ? 'por_vencer' : 'a_tiempo', venceEn: new Date(vence).toISOString() };
}

/** "en 15 min", "hace 20 min", "hace 3 h": para la tarjeta del tablero. */
export function tiempoRelativo(iso: string, ahora = new Date()): string {
  const ms = new Date(iso).getTime() - ahora.getTime();
  const min = Math.round(Math.abs(ms) / 60_000);
  const t = min < 60 ? `${Math.max(1, min)} min` : min < 48 * 60 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} días`;
  return ms >= 0 ? `en ${t}` : `hace ${t}`;
}

// ── Interacciones (línea de tiempo de la ficha 360) ──────────────────────────

export const TIPOS_INTERACCION = ['llamada', 'nota', 'correo', 'whatsapp', 'instagram', 'reunion', 'visita', 'propiedad_enviada', 'sistema'] as const;
export type TipoInteraccion = (typeof TIPOS_INTERACCION)[number];
export const NOMBRE_TIPO_INTERACCION: Record<TipoInteraccion, string> = {
  llamada: 'Llamada',
  nota: 'Nota',
  correo: 'Correo',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  reunion: 'Reunión',
  visita: 'Visita',
  propiedad_enviada: 'Propiedad enviada',
  sistema: 'Sistema',
};
/** Lo que el equipo registra a mano desde la ficha. */
export const TIPOS_INTERACCION_MANUAL = ['llamada', 'whatsapp', 'correo', 'reunion', 'nota'] as const satisfies readonly TipoInteraccion[];
export const DIRECCIONES = ['entrante', 'saliente', 'interna'] as const;
export type Direccion = (typeof DIRECCIONES)[number];

/** Una interacción del equipo con la persona cuenta como primer contacto (y cumple el SLA). */
export const cuentaComoContacto = (tipo: TipoInteraccion, direccion: Direccion) =>
  (direccion === 'saliente' && ['llamada', 'correo', 'whatsapp', 'instagram', 'propiedad_enviada'].includes(tipo)) || tipo === 'reunion' || tipo === 'visita';

export interface Interaccion {
  id: number;
  tipo: TipoInteraccion;
  direccion: Direccion;
  resumen: string;
  ocurrioEn: string;
  usuario: string | null;
  integracion: string | null;
  oportunidadId: number | null;
  propiedad: { id: number; codigo: string } | null;
}

// ── Tareas ───────────────────────────────────────────────────────────────────

export const PRIORIDADES = ['baja', 'normal', 'alta'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];
export const NOMBRE_PRIORIDAD: Record<Prioridad, string> = { baja: 'Baja', normal: 'Normal', alta: 'Alta' };
export type EstadoTarea = 'pendiente' | 'hecha' | 'cancelada';
export type OrigenTarea = 'manual' | 'sla' | 'autorizacion' | 'sistema';

export interface Tarea {
  id: number;
  titulo: string;
  detalle: string | null;
  responsable: { id: number; nombre: string };
  venceEn: string | null;
  prioridad: Prioridad;
  estado: EstadoTarea;
  origen: OrigenTarea;
  persona: { id: number; nombre: string } | null;
  oportunidadId: number | null;
  propiedad: { id: number; codigo: string } | null;
  hechaEn: string | null;
}

export const tareaVencida = (t: Pick<Tarea, 'estado' | 'venceEn'>, ahora = new Date()) => t.estado === 'pendiente' && t.venceEn !== null && new Date(t.venceEn) < ahora;

// ── Personas ─────────────────────────────────────────────────────────────────

export const ORIGENES_PERSONA = ['web', 'whatsapp', 'instagram', 'telefono', 'salon', 'referido', 'portal_externo', 'importacion', 'otro'] as const;
export type OrigenPersona = (typeof ORIGENES_PERSONA)[number];
export const NOMBRE_ORIGEN_PERSONA: Record<OrigenPersona, string> = {
  web: 'Sitio web',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  telefono: 'Teléfono',
  salon: 'En la oficina',
  referido: 'Referido',
  portal_externo: 'Portal externo',
  importacion: 'Importación',
  otro: 'Otro',
};
/** El canal de la consulta da el origen de una persona nueva. */
export const origenDeCanal = (c: Canal): OrigenPersona => (c === 'email' ? 'otro' : c);

export const nombreCompleto = (p: { nombre: string; apellido: string | null }) => (p.apellido ? `${p.nombre} ${p.apellido}` : p.nombre);
/** "Diego R.": como en los bocetos, para la tarjeta del tablero. */
export const nombreCorto = (p: { nombre: string; apellido: string | null }) => (p.apellido ? `${p.nombre} ${p.apellido.trim()[0]!.toUpperCase()}.` : p.nombre);

export const POR_PAGINA_PERSONAS = 50;

export interface FilaPersona {
  id: number;
  nombre: string;
  apellido: string | null;
  email: string | null;
  telefono: string | null;
  responsable: string | null;
  origen: OrigenPersona;
  oportunidadesAbiertas: number;
  ultimaActividad: string;
}

export interface DatosPersona {
  nombre: string;
  apellido: string | null;
  email: string | null;
  telefono: string | null;
  documentoTipo: 'dni' | 'cuit' | 'cuil' | 'pasaporte' | 'otro' | null;
  documentoNro: string | null;
  origen: OrigenPersona;
  notas: string | null;
  responsableId: number | null;
}

export interface Persona extends DatosPersona {
  id: number;
  telefonoClave: string | null;
  responsable: string | null;
  creadoEn: string;
  cuentaPortal: boolean;
  /** Último estado de cada consentimiento (Ley 25.326). */
  consentimientos: { finalidad: string; otorgado: boolean; en: string }[];
}

// ── Oportunidades ────────────────────────────────────────────────────────────

export interface BusquedaActiva {
  operacion: Operacion;
  moneda: Moneda;
  precioMinimo: string | null;
  precioMaximo: string | null;
  ambientesMin: number | null;
  dormitorios: number | null;
  banosMin: number | null;
  cocherasMin: number | null;
  /** Superficie cubierta mínima, en m². */
  supMin: string | null;
  /** Expensas máximas, en la moneda de la búsqueda. */
  expensasMax: string | null;
  /** Claves de amenities imprescindibles. */
  amenities: string[];
  tipos: { id: number; nombre: string }[];
  ubicaciones: { id: number; nombre: string }[];
  comentarios: string | null;
}

const miles = (v: string) => Number(v).toLocaleString('es-AR', { maximumFractionDigits: 0 });
const NOMBRE_OP_BUSQUEDA: Record<Operacion, string> = { venta: 'Compra', alquiler: 'Alquiler', alquiler_temporario: 'Temporario' };

/** "Alquiler · 2 amb. · Palermo · hasta $ 450.000": lo que busca, en una línea. */
export function resumenBusqueda(b: BusquedaActiva): string {
  const partes: string[] = [NOMBRE_OP_BUSQUEDA[b.operacion]];
  if (b.tipos.length) partes.push(b.tipos.map((t) => t.nombre.toLowerCase()).join(' o '));
  if (b.ambientesMin) partes.push(`${b.ambientesMin}+ amb.`);
  else if (b.dormitorios) partes.push(`${b.dormitorios}+ dorm.`);
  if (b.ubicaciones.length) partes.push(b.ubicaciones.map((u) => u.nombre).join(', '));
  const signo = b.moneda === 'USD' ? 'USD' : '$';
  if (b.precioMaximo) partes.push(`hasta ${signo} ${miles(b.precioMaximo)}`);
  else if (b.precioMinimo) partes.push(`desde ${signo} ${miles(b.precioMinimo)}`);
  return partes.join(' · ');
}

export interface TarjetaOportunidad {
  id: number;
  persona: { id: number; nombre: string; corto: string };
  operacion: OperacionOportunidad;
  etapaId: number;
  propiedad: { id: number; codigo: string } | null;
  responsable: { id: number; nombre: string } | null;
  titulo: string | null;
  busqueda: string | null;
  monto: string | null;
  moneda: Moneda | null;
  proximaAccion: string | null;
  proximaAccionEn: string | null;
  canal: Canal | null;
  sla: Sla | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface Oportunidad extends TarjetaOportunidad {
  embudo: ClaveEmbudo;
  etapa: Etapa;
  motivoPerdida: string | null;
  detallePerdida: string | null;
  primerContactoEn: string | null;
  cerradaEn: string | null;
  busquedaActiva: (BusquedaActiva & { id: number }) | null;
  /** Acciones que la persona puede hacer sobre esta oportunidad (las vuelve a verificar el servidor). */
  puede: { editar: boolean; asignar: boolean };
}

export interface CambioOportunidad {
  tipo: 'etapa' | 'responsable' | 'monto';
  detalle: string;
  usuario: string | null;
  en: string;
}

export interface ConsultaFicha {
  id: number;
  tipo: TipoConsulta;
  canal: Canal;
  mensaje: string | null;
  propiedad: { id: number; codigo: string } | null;
  oportunidadId: number | null;
  integracion: string | null;
  en: string;
}

/** Detalle de una oportunidad en una línea para la tarjeta: búsqueda, propiedad o título. */
export function detalleTarjeta(t: Pick<TarjetaOportunidad, 'operacion' | 'busqueda' | 'propiedad' | 'titulo'>): string {
  if (t.busqueda) return t.busqueda;
  const op = NOMBRE_OPERACION_OPORTUNIDAD[t.operacion];
  if (t.propiedad) return `${op} · consulta por ${t.propiedad.codigo}`;
  return t.titulo ? `${op} · ${t.titulo}` : op;
}

// ── Asignación automática ────────────────────────────────────────────────────

export interface ReglaAsignacion {
  id: number;
  orden: number;
  embudoId: number | null;
  canal: Canal | null;
  operacion: Operacion | null;
  tipoPropiedadId: number | null;
  ubicacionId: number | null;
  sucursalId: number | null;
  responsableId: number;
  activa: boolean;
}

export interface DatosAsignacion {
  embudoId: number;
  canal: Canal;
  operacion: Operacion;
  tipoPropiedadId: number | null;
  /** La ubicación de la propiedad (o la que indicó la persona) y todas las que la contienen. */
  ubicaciones: number[];
  sucursalId: number;
}

/** Primera regla activa (por orden) cuyos criterios cargados coinciden todos y cuyo responsable está disponible. */
export function reglaQueCoincide(reglas: ReglaAsignacion[], d: DatosAsignacion, disponibles: Set<number>): ReglaAsignacion | null {
  const igual = <T>(criterio: T | null, valor: T | null) => criterio === null || criterio === valor;
  return (
    [...reglas]
      .sort((a, b) => a.orden - b.orden || a.id - b.id)
      .find(
        (r) =>
          r.activa &&
          disponibles.has(r.responsableId) &&
          igual(r.embudoId, d.embudoId) &&
          igual(r.canal, d.canal) &&
          igual(r.operacion, d.operacion) &&
          igual(r.tipoPropiedadId, d.tipoPropiedadId) &&
          igual(r.sucursalId, d.sucursalId) &&
          (r.ubicacionId === null || d.ubicaciones.includes(r.ubicacionId)),
      ) ?? null
  );
}

/** Reparto rotativo: el siguiente después del último que recibió (en orden de id), dando la vuelta. */
export function siguienteRotativo(candidatos: number[], ultimo: number | null): number | null {
  if (!candidatos.length) return null;
  const orden = [...new Set(candidatos)].sort((a, b) => a - b);
  return orden.find((id) => ultimo === null || id > ultimo) ?? orden[0]!;
}

/** Por qué quedó asignada a esa persona (se guarda en la línea de tiempo). */
export type MotivoAsignacion = 'existente' | 'captador' | 'responsable_persona' | 'regla' | 'rotativa' | 'sin_agentes';
export const NOMBRE_MOTIVO_ASIGNACION: Record<MotivoAsignacion, string> = {
  existente: 'ya tenía una oportunidad abierta',
  captador: 'es quien captó la propiedad',
  responsable_persona: 'ya atendía a esta persona',
  regla: 'por una regla de asignación',
  rotativa: 'por reparto rotativo',
  sin_agentes: 'no hay agentes disponibles',
};

// ── Pantallas (datos que arma el servidor para cada vista) ───────────────────

export interface Tablero {
  embudo: Embudo;
  tarjetas: TarjetaOportunidad[];
  equipo: { id: number; nombre: string }[];
  motivos: { id: number; nombre: string }[];
  slaMinutos: number;
  puede: { crear: boolean; asignar: boolean; verTodos: boolean; editar: boolean };
}

export interface ResumenPanel {
  sinContactar: TarjetaOportunidad[];
  embudos: { clave: ClaveEmbudo; nombre: string; etapas: { etapa: string; resultado: 'abierta' | 'ganada' | 'perdida'; cantidad: number }[] }[];
  promedioPrimeraRespuesta: number | null;
  slaMinutos: number;
  verTodos: boolean;
}

export interface Ficha {
  persona: Persona;
  oportunidades: (Oportunidad & { historial: CambioOportunidad[]; enviadas: Enviada[]; tasacion: TasacionResumen | null; coincidencias: CoincidenciaPropiedad[] })[];
  interacciones: Interaccion[];
  visitas: Visita[];
  consultas: ConsultaFicha[];
  tareas: Tarea[];
  propiedades: { id: number; codigo: string; titulo: string | null; estado: string }[];
  embudos: Embudo[];
  motivos: { id: number; nombre: string }[];
  equipo: { id: number; nombre: string }[];
  tipos: { id: number; nombre: string }[];
  /** Lo que se puede pedir como imprescindible en "Qué busca" (los amenities que filtran en el portal). */
  amenities: { clave: string; nombre: string }[];
  /** Para agendar y gestionar visitas desde la ficha. */
  agenda: { equipo: { id: number; nombre: string }[]; motivos: { id: number; nombre: string }[]; duracionMin: number } | null;
  /** Para agendar tasaciones en las oportunidades de captación (null si no puede editar oportunidades). */
  tasacion: { tasadores: { id: number; nombre: string }[]; duracionMin: number; gestiona: boolean } | null;
  puede: { editar: boolean; registrar: boolean; tareaParaOtros: boolean; visitas: boolean };
}

export interface ConfiguracionCrm {
  reglas: (ReglaAsignacion & { ubicacion: string | null })[];
  slaMinutos: number;
  slaReasignar: boolean;
  alCaptador: boolean;
  opciones: {
    embudos: Pick<Embudo, 'id' | 'clave' | 'nombre'>[];
    tipos: { id: number; nombre: string }[];
    sucursales: { id: number; nombre: string }[];
    equipo: { id: number; nombre: string }[];
  };
}

// ── API de entrada ───────────────────────────────────────────────────────────

export const ALCANCES_TOKEN = ['consultas.crear', 'interacciones.crear'] as const;
export type AlcanceToken = (typeof ALCANCES_TOKEN)[number];

export interface TokenApi {
  id: number;
  nombre: string;
  prefijo: string;
  alcances: AlcanceToken[];
  venceEn: string | null;
  ultimoUso: string | null;
  creadoEn: string;
  creadoPor: string | null;
  estado: 'activo' | 'vencido' | 'revocado';
}
