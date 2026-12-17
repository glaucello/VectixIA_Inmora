import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { medidasImagen } from '@/dominio/marca';
import type { Tema } from '@/dominio/tema';
import { generarTokens } from '@/dominio/tokens-marca';
import { rutaSegura } from './archivos';

// Correo con la marca aplicada (tomado del CRM v3): logo, franja del color secundario, botón y pie
// del color primario. HTML de tablas con estilos en línea (lo que leen bien Gmail, Outlook y los
// clientes del celular), con el logo adjunto (cid) para que se vea aunque se bloqueen imágenes
// externas. Siempre va también la versión en texto plano.

export interface CorreoArmado {
  html: string;
  texto: string;
  /** Imágenes en línea (cid). Sin nombre de archivo: con nombre, Gmail las lista como adjuntos. */
  adjuntos: { filename: false; contentDisposition: 'inline'; content: Buffer; contentType: string; cid: string }[];
}

const CID_LOGO = 'logo@inmora';

const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Las direcciones sueltas del texto (ya escapado) quedan como enlace: no todos los clientes lo hacen solos. */
const enlazar = (html: string) => html.replace(/https?:\/\/[^\s<"]+/g, (u) => `<a href="${u}" style="color:inherit">${u}</a>`);

function parrafos(texto: string, color: string): string[] {
  return texto
    .trim()
    .split(/\n\s*\n/)
    .map((p) => `<p style="margin:0 0 14px;font:15px/1.55 Arial,Helvetica,sans-serif;color:${color}">${enlazar(escapar(p)).replace(/\n/g, '<br>')}</p>`);
}

async function logoDe(t: Tema): Promise<Buffer | null> {
  const archivo = t.logos.principal
    ? rutaSegura('marca', t.logos.principal)
    : path.join(/* turbopackIgnore: true */ process.cwd(), 'public', 'marca', 'logo-horizontal-transparente.png');
  return readFile(archivo).catch(() => null);
}

export async function correoConMarca(t: Tema, d: { mensaje: string; boton?: { texto: string; url: string } | null }): Promise<CorreoArmado> {
  const k = generarTokens(t.marca);
  const [primario, sobrePrimario, secundario, texto] = [k['--marca-primario']!, k['--marca-sobre-primario']!, k['--marca-secundario']!, k['--marca-texto']!];
  const adjuntos: CorreoArmado['adjuntos'] = [];
  let logo = `<span style="font:bold 22px Arial,Helvetica,sans-serif;color:${primario}">${escapar(t.nombreComercial)}</span>`;
  const contenido = await logoDe(t);
  const medidas = contenido ? medidasImagen(contenido) : null;
  if (contenido && medidas) {
    const alto = 40;
    const ancho = Math.min(240, Math.round((medidas.ancho / medidas.alto) * alto));
    const altoReal = Math.round((medidas.alto / medidas.ancho) * ancho);
    adjuntos.push({ filename: false, contentDisposition: 'inline', content: contenido, contentType: medidas.formato === 'png' ? 'image/png' : 'image/jpeg', cid: CID_LOGO });
    logo = `<img src="cid:${CID_LOGO}" width="${ancho}" height="${altoReal}" alt="${escapar(t.nombreComercial)}" style="display:block;border:0;height:${altoReal}px;width:${ancho}px">`;
  }
  const boton = d.boton
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 18px"><tr><td style="background:${primario};border-radius:8px">` +
      `<a href="${escapar(d.boton.url)}" style="display:inline-block;padding:13px 22px;font:bold 15px Arial,Helvetica,sans-serif;color:${sobrePrimario};text-decoration:none">${escapar(d.boton.texto)}</a>` +
      `</td></tr></table>`
    : '';
  // Con tres párrafos o más, el botón va antes del último; si no, al final.
  const ps = parrafos(d.mensaje, texto);
  const corte = ps.length >= 3 ? ps.length - 1 : ps.length;
  const cuerpo = [...ps.slice(0, corte), boton, ...ps.slice(corte)].join('');
  const pie = [t.nombreComercial, t.eslogan].filter(Boolean).map((x) => escapar(x!)).join(' · ');
  const html =
    '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#f1f5f9">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #d5dee8">' +
    `<tr><td style="padding:22px 28px">${logo}</td></tr>` +
    `<tr><td style="height:4px;line-height:4px;font-size:0;background:${secundario}">&nbsp;</td></tr>` +
    `<tr><td style="padding:26px 28px 12px">${cuerpo}</td></tr>` +
    `<tr><td style="padding:16px 28px;background:${primario};font:13px/1.4 Arial,Helvetica,sans-serif;color:${sobrePrimario}">${pie}</td></tr>` +
    '</table></td></tr></table></body></html>';
  const plano = d.boton ? `${d.mensaje.trim()}\n\n${d.boton.texto}: ${d.boton.url}` : d.mensaje.trim();
  return { html, texto: plano, adjuntos };
}
