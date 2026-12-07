import 'server-only';
import type { Manejador } from './cola';
import { manejadorCorreo } from './correo';
import { manejadorMep } from './cotizaciones';

/** Tipos de trabajo que procesa el worker. Uno nuevo se suma acá. */
export const MANEJADORES: Record<string, Manejador> = {
  'correo.enviar': manejadorCorreo,
  'cotizacion.mep': manejadorMep,
};
