import type { MetadataRoute } from 'next';
import { urlFicha } from '@/dominio/portal-busqueda';
import { publicadas } from '@/server/servicios/portal-busqueda';

// Se arma en cada pedido (lee la base): nunca durante el build.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const props = await publicadas();
  return [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/buscar`, changeFrequency: 'daily', priority: 0.8 },
    ...props.map((p) => ({ url: `${base}${urlFicha(p.codigo, p.titulo)}`, lastModified: p.actualizadaEn, changeFrequency: 'weekly' as const, priority: 0.7 })),
  ];
}
