import 'server-only';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { PLANTILLAS, faltantes, rellenar, type ClavePlantilla } from '@/dominio/correos';
import { carpetaAdjuntos } from '../archivos';
import { config, esProduccion } from '../config';
import { correoConMarca } from '../correo-marca';
import { pool } from '../db';
import * as repo from '../repos/correos';
import type { Ejecutor } from '../repos/tipos';
import { descifrar } from '../seguridad/cifrado';
import { ErrorDefinitivo, encolar, type Manejador } from './cola';
import { temaDelSitio } from './tema';

// Correo saliente. Nunca se envía dentro del pedido: se registra en correos_enviados y se encola
// (en la misma transacción que lo origina); el worker lo arma con la marca aplicada y lo manda.
// Con SMTP configurado se envía por SMTP. Sin SMTP y fuera de producción, se guarda como .eml en
// la carpeta de correos locales (para verlo en la PC). En producción sin SMTP, queda con error.

export interface DatosCorreo {
  plantilla: ClavePlantilla;
  destinatario: string;
  variables: Record<string, string>;
  personaId?: number | null;
  usuarioDestinoId?: number | null;
  entidad?: string | null;
  entidadId?: number | null;
  enviadoPor?: number | null;
}

export async function encolarCorreo(ex: Ejecutor, d: DatosCorreo): Promise<number> {
  const p = PLANTILLAS[d.plantilla];
  const falta = faltantes(p, d.variables);
  if (falta.length) throw new Error(`Faltan variables para el correo ${d.plantilla}: ${falta.join(', ')}`);
  const tema = await temaDelSitio();
  const propia = await repo.plantillaGuardada(ex, d.plantilla);
  const asunto = rellenar(propia?.asunto ?? p.asunto, { ...d.variables, marca: tema.nombreComercial });
  const correoId = await repo.crear(ex, { ...d, asunto });
  await encolar(ex, { tipo: 'correo.enviar', carga: { correoId, plantilla: d.plantilla, variables: d.variables }, prioridad: 2, maxIntentos: 6 });
  return correoId;
}

/** Carpeta de los correos que no salen por SMTP en la PC (se abren con doble clic). */
export const carpetaCorreosLocales = () => process.env.CORREO_CARPETA || path.join(/* turbopackIgnore: true */ carpetaAdjuntos(), 'correos-locales');

export function transporteSmtp(s: repo.SmtpFila) {
  return nodemailer.createTransport({
    host: s.servidor!,
    port: s.puerto,
    secure: !!s.seguro,
    requireTLS: !s.seguro && esProduccion(),
    auth: s.usuario ? { user: s.usuario, pass: s.clave ? descifrar(s.clave, config().MFA_ENCRYPTION_KEY) : '' } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

interface CargaCorreo {
  correoId: number;
  plantilla: ClavePlantilla;
  variables: Record<string, string>;
}

function leerCarga(c: unknown): CargaCorreo {
  const x = c as Partial<CargaCorreo>;
  if (!x || typeof x.correoId !== 'number' || !x.plantilla || !(x.plantilla in PLANTILLAS) || typeof x.variables !== 'object') {
    throw new ErrorDefinitivo('Carga de correo inválida.');
  }
  return x as CargaCorreo;
}

async function enviar(carga: unknown, t: { ultimo: boolean }): Promise<void> {
  const c = leerCarga(carga);
  const db = pool();
  const correo = await repo.buscar(db, c.correoId);
  if (!correo) throw new ErrorDefinitivo(`No existe el correo ${c.correoId}.`);
  if (correo.estado === 'enviado') return; // reintento de algo que ya salió
  const p = PLANTILLAS[c.plantilla];
  const tema = await temaDelSitio();
  const v = { ...c.variables, marca: tema.nombreComercial };
  const propia = await repo.plantillaGuardada(db, c.plantilla);
  const boton = 'boton' in p ? { texto: rellenar(p.boton.texto, v), url: rellenar(p.boton.url, v) } : null;
  if (boton && !/^https?:\/\//.test(boton.url)) throw new ErrorDefinitivo('El enlace del botón no es una dirección web.');
  const armado = await correoConMarca(tema, { mensaje: rellenar(propia?.cuerpo ?? p.cuerpo, v), boton });
  const s = await repo.smtp(db);
  const mensaje = {
    from: { name: s.remitente_nombre || tema.nombreComercial, address: s.remitente_email || 'no-responder@localhost' },
    to: correo.destinatario,
    subject: correo.asunto,
    text: armado.texto,
    html: armado.html,
    attachments: armado.adjuntos,
  };
  try {
    if (s.servidor && s.remitente_email) {
      await transporteSmtp(s).sendMail(mensaje);
    } else if (!esProduccion()) {
      const r = await nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' }).sendMail(mensaje);
      const carpeta = carpetaCorreosLocales();
      await mkdir(carpeta, { recursive: true });
      const nombre = `${new Date().toISOString().replace(/[:.]/g, '-')}-${correo.id}-${c.plantilla}.eml`;
      await writeFile(path.join(/* turbopackIgnore: true */ carpeta, nombre), r.message as Buffer);
    } else {
      throw new ErrorDefinitivo('Falta configurar el servidor SMTP y el correo remitente.');
    }
    await repo.marcar(db, correo.id, true, null);
  } catch (e) {
    const detalle = e instanceof Error ? e.message : String(e);
    // Mientras haya reintentos queda "pendiente" a la vista; al agotarlos, "error".
    if (t.ultimo || e instanceof ErrorDefinitivo) await repo.marcar(db, correo.id, false, detalle);
    throw e;
  }
}

export const manejadorCorreo: Manejador = {
  ejecutar: enviar,
  // Al terminar no queda guardado el enlace (con su token) en la cola.
  cargaFinal: (c) => ({ correoId: (c as CargaCorreo)?.correoId, plantilla: (c as CargaCorreo)?.plantilla }),
};
