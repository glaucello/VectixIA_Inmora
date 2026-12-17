import 'server-only';
import type { Manejador } from './cola';
import { manejadorCorreo } from './correo';
import { manejadorMep } from './cotizaciones';
import { manejadorMatching } from './matching';

/** Tipos de trabajo que procesa el worker. Uno nuevo se suma acá. */
export const MANEJADORES: Record<string, Manejador> = {
  'correo.enviar': manejadorCorreo,
  'cotizacion.mep': manejadorMep,
  'matching.propiedad': manejadorMatching,
};
