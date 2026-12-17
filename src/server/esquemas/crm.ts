import 'server-only';
import { z } from 'zod';
import {
  CANALES,
  DIRECCIONES,
  EMBUDOS,
  OPERACIONES_OPORTUNIDAD,
  ORIGENES_PERSONA,
  PRIORIDADES,
  TIPOS_CONSULTA,
  TIPOS_INTERACCION_MANUAL,
} from '@/dominio/crm';
import { MONEDAS, OPERACIONES } from '@/dominio/propiedades';
import { claveTelefono } from '@/dominio/telefono';
import { ALCANCES_TOKEN } from '../repos/entrada';

// Cuerpos de los pedidos del CRM: pantalla (camelCase), formulario del portal y API de entrada
// (snake_case: la usan sistemas externos como n8n).

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullish()
    .transform((v) => (v ? v : null));

const correo = z
  .string()
  .trim()
  .max(254)
  .nullish()
  .transform((v) => (v ? v.toLowerCase() : null))
  .refine((v) => v === null || z.email().safeParse(v).success, 'El correo no es válido.');

const telefono = texto(40).refine((v) => v === null || claveTelefono(v) !== null, 'El teléfono no es válido (ejemplo: 221 444-5566 o +54 9 11 2345-6789).');
const id = z.number().int().positive();
const fechaIso = z.iso.datetime({ offset: true, message: 'Fecha inválida.' });
const monto = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Escribí el monto sin puntos de miles (ej.: 125000).')
  .nullish()
  .transform((v) => v ?? null);

// ── Personas ─────────────────────────────────────────────────────────────────

export const DatosPersona = z
  .object({
    nombre: z.string().trim().min(1, 'Escribí el nombre.').max(120),
    apellido: texto(120),
    email: correo,
    telefono,
    documentoTipo: z.enum(['dni', 'cuit', 'cuil', 'pasaporte', 'otro']).nullish().transform((v) => v ?? null),
    documentoNro: texto(20),
    origen: z.enum(ORIGENES_PERSONA).default('otro'),
    notas: texto(4000),
    responsableId: id.nullish().transform((v) => v ?? null),
  })
  .strict();

export const NuevaInteraccion = z
  .object({
    tipo: z.enum(TIPOS_INTERACCION_MANUAL),
    direccion: z.enum(DIRECCIONES),
    resumen: z.string().trim().min(1, 'Contá brevemente qué pasó.').max(4000),
    oportunidadId: id.nullish().transform((v) => v ?? null),
    ocurrioEn: fechaIso.nullish().transform((v) => v ?? null),
  })
  .strict();

// ── Oportunidades ────────────────────────────────────────────────────────────

export const NuevaOportunidad = z
  .object({
    personaId: id.nullish().transform((v) => v ?? null),
    persona: z
      .object({ nombre: z.string().trim().max(120).default(''), apellido: texto(120), email: correo, telefono })
      .strict()
      .default({ nombre: '', apellido: null, email: null, telefono: null }),
    embudo: z.enum(EMBUDOS),
    operacion: z.enum(OPERACIONES_OPORTUNIDAD),
    canal: z.enum(CANALES),
    propiedadCodigo: texto(20),
    mensaje: texto(4000),
    titulo: texto(160),
    responsableId: id.nullish().transform((v) => v ?? null),
  })
  .strict()
  .refine((d) => d.personaId !== null || d.persona.nombre.length > 0, { message: 'Escribí el nombre de la persona.', path: ['persona', 'nombre'] })
  .refine((d) => d.personaId !== null || d.persona.email !== null || d.persona.telefono !== null, { message: 'Cargá un correo o un teléfono.', path: ['persona', 'telefono'] });

export const MoverOportunidad = z
  .object({ etapaId: z.number().int().positive(), motivoId: z.number().int().positive().nullish().transform((v) => v ?? null), detalle: texto(300) })
  .strict();

export const AsignarOportunidad = z.object({ responsableId: id.nullable() }).strict();

export const EditarOportunidad = z
  .object({
    titulo: texto(160),
    operacion: z.enum(OPERACIONES_OPORTUNIDAD),
    montoEstimado: monto,
    moneda: z.enum(MONEDAS).nullish().transform((v) => v ?? null),
    proximaAccion: texto(200),
    proximaAccionEn: fechaIso.nullish().transform((v) => v ?? null),
  })
  .strict()
  .refine((d) => !d.montoEstimado || d.moneda, { message: 'Elegí la moneda del monto.', path: ['moneda'] });

const enteroChico = z.number().int().min(0).max(50).nullish().transform((v) => v ?? null);
export const BusquedaActiva = z
  .object({
    operacion: z.enum(OPERACIONES),
    moneda: z.enum(MONEDAS),
    precioMinimo: monto,
    precioMaximo: monto,
    ambientesMin: enteroChico,
    dormitorios: enteroChico,
    banosMin: enteroChico,
    cocherasMin: enteroChico,
    supMin: monto,
    expensasMax: monto,
    amenities: z
      .array(z.string().trim().regex(/^[a-z0-9_]{1,40}$/))
      .max(30)
      .nullish()
      .transform((a) => [...new Set(a ?? [])]),
    comentarios: texto(1000),
    tipos: z.array(id).max(20).transform((a) => [...new Set(a)]),
    ubicaciones: z.array(id).max(30).transform((a) => [...new Set(a)]),
  })
  .strict()
  .refine((d) => !d.precioMinimo || !d.precioMaximo || Number(d.precioMinimo) <= Number(d.precioMaximo), { message: 'El mínimo no puede ser mayor que el máximo.', path: ['precioMaximo'] });

// ── Tareas ───────────────────────────────────────────────────────────────────

export const NuevaTarea = z
  .object({
    titulo: z.string().trim().min(1, 'Escribí qué hay que hacer.').max(200),
    detalle: texto(1000),
    responsableId: id.nullish().transform((v) => v ?? null),
    venceEn: fechaIso.nullish().transform((v) => v ?? null),
    prioridad: z.enum(PRIORIDADES).default('normal'),
    personaId: id.nullish().transform((v) => v ?? null),
    oportunidadId: id.nullish().transform((v) => v ?? null),
  })
  .strict();

export const EstadoTarea = z.object({ estado: z.enum(['pendiente', 'hecha', 'cancelada']) }).strict();

// ── Configuración ────────────────────────────────────────────────────────────

export const ConfiguracionCrm = z
  .object({
    reglas: z
      .array(
        z
          .object({
            embudoId: id.nullable(),
            canal: z.enum(CANALES).nullable(),
            operacion: z.enum(OPERACIONES).nullable(),
            tipoPropiedadId: id.nullable(),
            ubicacionId: id.nullable(),
            sucursalId: id.nullable(),
            responsableId: id,
            activa: z.boolean(),
          })
          .strict(),
      )
      .max(100, 'Máximo 100 reglas.'),
    slaMinutos: z.number().int().min(0, 'Usá 0 para no controlar el plazo.').max(10080, 'Como mucho una semana (10080 minutos).'),
    slaReasignar: z.boolean(),
    alCaptador: z.boolean(),
  })
  .strict();

export const TokenNuevo = z
  .object({
    nombre: z.string().trim().min(1, 'Completá el nombre.').max(80, 'Máximo 80 caracteres.'),
    alcances: z
      .array(z.enum(ALCANCES_TOKEN))
      .min(1, 'Elegí al menos un permiso.')
      .transform((a) => [...new Set(a)]),
    venceEnDias: z.number().int().min(1).max(730).nullish().transform((v) => v ?? null),
  })
  .strict();

export const MarcarLeidas = z.object({ ids: z.array(id).max(100).nullable() }).strict();

// ── Formularios del portal ───────────────────────────────────────────────────

export const ConsultaPortal = z
  .object({
    tipo: z.enum(['consulta', 'solicitud_visita', 'tasacion']),
    propiedadId: id.nullish().transform((v) => v ?? null),
    nombre: z.string().trim().min(1, 'Escribí tu nombre.').max(120),
    apellido: texto(120),
    email: correo,
    telefono,
    mensaje: texto(2000),
    /** Tasación: qué quiere hacer y dónde está la propiedad. */
    operacion: z.enum(['venta', 'alquilar_propiedad']).nullish().transform((v) => v ?? null),
    tipoPropiedad: texto(60),
    direccion: texto(200),
    ubicacionId: id.nullish().transform((v) => v ?? null),
    aceptaPolitica: z.literal(true, 'Para enviar la consulta tenés que aceptar la política de privacidad.'),
    aceptaComunicaciones: z.boolean().default(false),
    /** Campo trampa: invisible para las personas; si viene con algo, es un robot. */
    sitioWeb: z.string().max(200).nullish(),
    origen: texto(60),
  })
  .strict()
  .refine((d) => d.email !== null || d.telefono !== null, { message: 'Dejanos un correo o un teléfono para responderte.', path: ['telefono'] })
  .refine((d) => d.tipo === 'tasacion' || d.propiedadId !== null, { message: 'Falta la propiedad.', path: ['propiedadId'] })
  .refine((d) => d.tipo !== 'tasacion' || d.direccion !== null, { message: 'Contanos dónde está la propiedad.', path: ['direccion'] });

// ── API de entrada ───────────────────────────────────────────────────────────

/** Fecha del mensaje: ISO 8601; si no viene, ahora. No se aceptan fechas en el futuro (5 minutos de margen). */
const fechaEntrada = z
  .string()
  .datetime({ offset: true, message: 'La fecha tiene que estar en formato ISO 8601.' })
  .nullish()
  .transform((v) => (v ? new Date(v) : new Date()))
  .refine((d) => d.getTime() <= Date.now() + 5 * 60_000, 'La fecha no puede estar en el futuro.');

export const ConsultaEntrante = z
  .object({
    canal: z.enum(['web', 'whatsapp', 'instagram', 'telefono', 'portal_externo', 'email', 'otro']),
    tipo: z.enum(TIPOS_CONSULTA).default('consulta'),
    operacion: z.enum(OPERACIONES_OPORTUNIDAD).nullish().transform((v) => v ?? null),
    nombre: z.string().trim().min(1, 'Completá nombre.').max(120, 'Máximo 120 caracteres.'),
    apellido: texto(120),
    email: correo,
    telefono,
    propiedad_codigo: texto(20),
    mensaje: texto(4000),
    utm_fuente: texto(60),
    utm_medio: texto(60),
    utm_campana: texto(100),
    externo_id: texto(120),
    fecha: fechaEntrada,
  })
  .strict()
  .refine((d) => d.email !== null || d.telefono !== null, { message: 'Mandá email o telefono (al menos uno).', path: ['email'] });

export const InteraccionEntrante = z
  .object({
    tipo: z.enum(['whatsapp', 'instagram', 'correo', 'nota', 'llamada']),
    direccion: z.enum(['entrante', 'saliente']).default('entrante'),
    email: correo,
    telefono,
    resumen: z.string().trim().min(1, 'Completá resumen.').max(4000, 'Máximo 4000 caracteres.'),
    externo_id: texto(120),
    fecha: fechaEntrada,
  })
  .strict()
  .refine((d) => d.email !== null || d.telefono !== null, { message: 'Mandá email o telefono (al menos uno).', path: ['email'] });

/** Idempotency-Key: texto visible de 1 a 100 caracteres. */
export const ClaveIdempotencia = z
  .string()
  .trim()
  .regex(/^[\x21-\x7e]{1,100}$/, 'Idempotency-Key: de 1 a 100 caracteres visibles, sin espacios.');
