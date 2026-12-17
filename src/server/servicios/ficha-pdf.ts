import 'server-only';
import { createHash } from 'node:crypto';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { fechaAr } from '@/dominio/agenda';
import type { FichaPortal } from '@/dominio/portal-busqueda';
import { codigoPara } from '@/dominio/propiedades';
import { pool } from '../db';
import { logoParaPdf } from '../pdf/base';
import { fichaPdf, PROPORCION_FOTO, PROPORCION_PORTADA } from '../pdf/ficha';
import { datos, matriculadoPrincipal } from '../repos/inmobiliaria';
import * as portalRepo from '../repos/portal-busqueda';
import { exigir } from './acceso';
import type { Contexto } from './auth';
import { ErrorApp } from './errores';
import { archivoPublico } from './medios';
import { registrarEvento } from './portal-busqueda';
import { exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';
import { temaDelSitio } from './tema';

// PDF de la ficha (M1). Se arma al pedirlo y se guarda un rato en memoria: es una ruta pública y
// procesar las fotos cuesta, así que pedirla muchas veces no vuelve a generarla.

const MAX_FOTOS = 6;
const MAX_PLANOS = 2;
const MAX_CACHE = 20;
const cache = new Map<string, Promise<Buffer>>();

export interface ArchivoFicha {
  contenido: Buffer;
  nombre: string;
}

/** Foto del portal como JPG (pdfkit no lee WebP). Si falta el archivo, la ficha sale sin ella. */
async function comoJpg(id: number, ancho: number, proporcion: number | null): Promise<Buffer | null> {
  try {
    const { contenido } = await archivoPublico(id, 'grande');
    const alto = proporcion ? Math.round(ancho / proporcion) : ancho;
    return await sharp(contenido)
      .resize({ width: ancho, height: alto, fit: proporcion ? 'cover' : 'inside', withoutEnlargement: !proporcion })
      .flatten({ background: '#FFFFFF' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}

async function generar(f: FichaPortal): Promise<Buffer> {
  const db = pool();
  const [tema, contacto, matriculado] = await Promise.all([temaDelSitio(), datos(db), matriculadoPrincipal(db)]);
  const base = (process.env.APP_URL ?? '').replace(/\/$/, '');
  const enlace = base ? `${base}/propiedad/${f.slug}` : null;
  const ahora = new Date();
  // La fecha va en el PDF: entra en la clave para que cambie de un día al otro.
  const clave = createHash('sha256')
    .update(JSON.stringify([f, contacto, matriculado, tema, enlace, fechaAr(ahora)]))
    .digest('hex');
  const guardado = cache.get(clave);
  if (guardado) return guardado;

  const armar = async () => {
    const [primera, ...resto] = f.medios.filter((m) => m.tipo === 'foto').slice(0, MAX_FOTOS + 1);
    const planos = f.medios.filter((m) => m.tipo === 'plano').slice(0, MAX_PLANOS);
    const hay = (l: (Buffer | null)[]) => l.filter((b): b is Buffer => b !== null);
    const [logo, portada, fotos, dibujos, qr] = await Promise.all([
      logoParaPdf(tema),
      primera ? comoJpg(primera.id, 1400, PROPORCION_PORTADA) : null,
      Promise.all(resto.map((m) => comoJpg(m.id, 800, PROPORCION_FOTO))),
      Promise.all(planos.map((m) => comoJpg(m.id, 1400, null))),
      enlace ? QRCode.toBuffer(enlace, { margin: 0, width: 360, errorCorrectionLevel: 'M' }) : null,
    ]);
    return fichaPdf({ tema, logo, f, contacto, matriculado, portada, fotos: hay(fotos), planos: hay(dibujos), enlace, qr, ahora });
  };
  const pedido = armar();
  cache.set(clave, pedido);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  // Si falla, el próximo pedido vuelve a intentar.
  pedido.catch(() => cache.delete(clave));
  return pedido;
}

const archivo = async (f: FichaPortal): Promise<ArchivoFicha> => ({ contenido: await generar(f), nombre: `${f.slug}.pdf` });

/** Descarga desde el portal, sin sesión: solo propiedades publicadas. Cuenta en las estadísticas. */
export async function fichaPdfPublica(codigo: string, ctx: Contexto, contar = true): Promise<ArchivoFicha> {
  const f = await portalRepo.ficha(pool(), codigo);
  if (!f) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad.');
  const r = await archivo(f);
  if (contar) await registrarEvento('descarga_pdf', f.id, ctx, null);
  return r;
}

/** La misma ficha desde el panel, sin contarla como visita de un interesado. */
export async function fichaPdfInterna(u: Usuario, propiedadId: number): Promise<ArchivoFicha> {
  exigir(u, 'propiedades.ver');
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  const f = await portalRepo.ficha(db, codigoPara(propiedadId));
  if (!f) throw new ErrorApp(409, 'no_publicada', 'La ficha en PDF se genera cuando la propiedad está publicada en el portal.');
  return archivo(f);
}
