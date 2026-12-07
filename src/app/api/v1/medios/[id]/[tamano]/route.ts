import { NextResponse } from 'next/server';
import { ES_TAMANO } from '@/dominio/medios';
import { numeroDeUrl, requerirSesionApi, ruta } from '@/server/http';
import { ErrorApp } from '@/server/servicios/errores';
import { archivo } from '@/server/servicios/medios';

type Ctx = { params: Promise<{ id: string; tamano: string }> };

// Imagen para el backoffice (cualquier estado de la propiedad). "original" pide poder editarla.
// Caché privada: el archivo no cambia (cada subida tiene su carpeta), pero depende de la sesión.
export const GET = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.ver');
  const { id, tamano } = await ctx.params;
  if (tamano !== 'original' && !ES_TAMANO(tamano)) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa foto.');
  const r = await archivo(u, numeroDeUrl(id), tamano);
  return new NextResponse(new Uint8Array(r.contenido), {
    headers: {
      'Content-Type': r.mime,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      ...(tamano === 'original' ? { 'Content-Disposition': `attachment; filename="foto-${id}.jpg"` } : {}),
    },
  });
});
