import { NextResponse } from 'next/server';
import { consulta, contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { descargarInforme, informar } from '@/server/servicios/tasaciones';

// Generar una versión nueva del informe PDF.
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  return NextResponse.json(await informar(u, await idDe(ctx), contexto(req).ip), { status: 201 });
});

// Descargar el informe (la última versión, o ?version=N).
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  const v = Number(consulta(req).version);
  const r = await descargarInforme(u, await idDe(ctx), Number.isInteger(v) && v > 0 ? v : null);
  return new NextResponse(new Uint8Array(r.contenido), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${r.nombre}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
