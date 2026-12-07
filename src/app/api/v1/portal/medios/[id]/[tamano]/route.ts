import { NextResponse } from 'next/server';
import { ES_TAMANO } from '@/dominio/medios';
import { numeroDeUrl, ruta } from '@/server/http';
import { ErrorApp } from '@/server/servicios/errores';
import { archivoPublico } from '@/server/servicios/medios';

type Ctx = { params: Promise<{ id: string; tamano: string }> };

// Imagen pública para el portal: solo de propiedades publicadas (las demás responden 404). Sin
// original. Caché compartida corta: si la propiedad deja de estar publicada, deja de verse pronto.
export const GET = ruta<Ctx>(async (_req, ctx) => {
  const { id, tamano } = await ctx.params;
  if (!ES_TAMANO(tamano)) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa foto.');
  const r = await archivoPublico(numeroDeUrl(id), tamano);
  return new NextResponse(new Uint8Array(r.contenido), {
    headers: { 'Content-Type': r.mime, 'Cache-Control': 'public, max-age=600, stale-while-revalidate=86400', 'X-Content-Type-Options': 'nosniff' },
  });
});
