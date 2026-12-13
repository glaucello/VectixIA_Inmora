import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { MetadataRoute } from 'next';
import sharp from 'sharp';
import type { Tema } from '@/dominio/tema';
import { generarTokens, tokensExternos } from '@/dominio/tokens-marca';
import { logoDelSitio } from './marca';

// App instalable (PWA) con la marca aplicada: nombre, colores e íconos salen de Identidad de marca.
// El manifiesto se enlaza solo desde el panel: a quien visita el portal no se le ofrece instalarla.

export const ICONOS_APP = {
  '180': { lado: 180, aire: 0.14 }, // iPhone (apple-touch-icon): lo recorta el sistema
  '192': { lado: 192, aire: 0.08 },
  '512': { lado: 512, aire: 0.08 },
  // Android puede recortarlo en círculo: el logo queda dentro de la zona segura (80 % central).
  'recortable-512': { lado: 512, aire: 0.22 },
} as const;
export type IconoApp = keyof typeof ICONOS_APP;

export const urlIconoApp = (t: Pick<Tema, 'version'>, i: IconoApp) => `/api/v1/app/icono/${i}?v=${encodeURIComponent(t.version)}`;

export function manifiesto(t: Tema): MetadataRoute.Manifest {
  const colores = tokensExternos(generarTokens(t.marca)).pwa;
  return {
    id: '/hoy',
    name: t.nombreComercial,
    short_name: t.nombreComercial,
    description: `Agenda, propiedades y visitas del equipo de ${t.nombreComercial}.`,
    lang: 'es-AR',
    start_url: '/hoy',
    scope: '/',
    display: 'standalone',
    theme_color: colores.theme_color,
    background_color: colores.background_color,
    icons: [
      { src: urlIconoApp(t, '192'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: urlIconoApp(t, '512'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: urlIconoApp(t, 'recortable-512'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Agenda de la semana', url: '/agenda' },
      { name: 'Propiedades', url: '/propiedades' },
    ],
  };
}

/** Isotipo de la marca; si no hay, su logo principal; si no subió ninguno, el de VectixIA (misma regla que el menú). */
async function logoParaIcono(t: Tema): Promise<Buffer> {
  for (const variante of ['isotipo', 'principal'] as const) {
    if (!t.logos[variante]) continue;
    const propio = await logoDelSitio(variante).catch(() => null);
    if (propio) return propio.contenido;
  }
  return readFile(path.join(/* turbopackIgnore: true */ process.cwd(), 'public', 'marca', 'logo-isotipo-transparente.png'));
}

export async function iconoApp(t: Tema, i: IconoApp): Promise<Buffer> {
  const { lado, aire } = ICONOS_APP[i];
  const caja = Math.round(lado * (1 - aire * 2));
  const fondo = generarTokens(t.marca)['--marca-superficie']!;
  const logo = await sharp(await logoParaIcono(t)).resize({ width: caja, height: caja, fit: 'inside' }).png().toBuffer();
  // Opaco a propósito: iOS pinta de negro lo transparente.
  return sharp({ create: { width: lado, height: lado, channels: 3, background: fondo } }).composite([{ input: logo, gravity: 'centre' }]).removeAlpha().png().toBuffer();
}

const html = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Service worker mínimo: no guarda páginas ni datos de clientes en el teléfono (sin modo sin
 * conexión en el MVP). Solo cambia la pantalla de error del navegador por una con la marca.
 */
export function codigoServiceWorker(t: Tema): string {
  const k = generarTokens(t.marca);
  const pagina = `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión · ${html(t.nombreComercial)}</title><style>
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:${k['--marca-fondo']};color:${k['--marca-texto']};font:16px/1.5 system-ui,sans-serif;text-align:center}
main{max-width:340px}h1{font-size:22px;margin:0 0 8px;color:${k['--marca-primario']}}p{margin:0 0 20px}
a{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:8px;background:${k['--marca-primario']};color:${k['--marca-sobre-primario']};font-weight:600;text-decoration:none}
</style></head><body><main><h1>Sin conexión</h1><p>No pudimos conectar con ${html(t.nombreComercial)}. Revisá la señal o el wifi y volvé a intentar.</p><a href="">Reintentar</a></main></body></html>`;
  return `// Generado con la marca aplicada (versión ${t.version.replace(/[^\w.-]/g, '')}).
const SIN_CONEXION = ${JSON.stringify(pagina)};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate' || e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).catch(() => new Response(SIN_CONEXION, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })));
});
`;
}
