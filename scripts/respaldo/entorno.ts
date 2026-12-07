// Opciones del respaldo a partir de las variables de entorno (PC, contenedor y respaldo programado).
import path from 'node:path';
import { leerClave } from './formato';
import type { Conexion } from './mysql';
import type { OpcionesRespaldo } from './operaciones';

const req = (k: string) => {
  const v = process.env[k];
  if (v === undefined) throw new Error(`Falta la variable ${k}`);
  return v;
};

export const conexionDesdeEntorno = (): Conexion => ({ host: req('DB_HOST'), port: Number(req('DB_PORT')), user: req('DB_USER'), password: req('DB_PASSWORD') });

export function opcionesDesdeEntorno(): OpcionesRespaldo {
  return {
    conexion: conexionDesdeEntorno(),
    base: req('DB_NAME'),
    carpetaArchivos: path.resolve(process.env.UPLOADS_DIR || 'uploads'),
    destino: path.resolve(process.env.RESPALDO_DIR || 'respaldos'),
    clave: leerClave(process.env.RESPALDO_CLAVE),
    conservar: Number(process.env.RESPALDO_CONSERVAR || 14),
  };
}

/** Próxima vez que el reloj marque HH:MM (hora local del proceso; en el contenedor, TZ). */
export function proximaEjecucion(hora: string, ahora = new Date()): Date {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora);
  if (!m) throw new Error(`RESPALDO_HORA inválida: "${hora}". Formato HH:MM, por ejemplo 03:00.`);
  const d = new Date(ahora);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d.getTime() <= ahora.getTime()) d.setDate(d.getDate() + 1);
  return d;
}
