import { NextResponse } from 'next/server';
import { AgendarTasacion } from '@/server/esquemas/tasaciones';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { agendar } from '@/server/servicios/tasaciones';

// Agendar la tasación de una oportunidad de captación (crea la propiedad en borrador si hace falta).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  return NextResponse.json(await agendar(u, await idDe(ctx), await leerJson(req, AgendarTasacion), contexto(req).ip), { status: 201 });
});
