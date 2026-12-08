import { NextResponse } from 'next/server';
import { AccionVisita } from '@/server/esquemas/agenda';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { actuar } from '@/server/servicios/visitas';

// Confirmar, cancelar, reprogramar o cargar la devolución de una visita.
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'visitas.gestionar');
  return NextResponse.json(await actuar(u, await idDe(ctx), await leerJson(req, AccionVisita), contexto(req).ip));
});
