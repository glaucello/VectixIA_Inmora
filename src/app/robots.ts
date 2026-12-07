import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

// Solo el portal se indexa, y solo en producción bajo HTTPS. El backoffice y la API, nunca.
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL ?? '').replace(/\/$/, '');
  const produccion = process.env.NODE_ENV === 'production' && base.startsWith('https://');
  if (!produccion) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: ['/', '/buscar', '/propiedad/', '/api/v1/portal/medios/'], disallow: ['/api/', '/panel', '/login', '/portal/', '/propiedades', '/marca', '/usuarios', '/maestros'] },
    sitemap: `${base}/sitemap.xml`,
  };
}
