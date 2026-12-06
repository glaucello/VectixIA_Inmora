import { NextResponse } from 'next/server';
import { ManualEdicion } from '@/server/esquemas/marca';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { detalleManual, editarManual } from '@/server/servicios/marca';

// Un manual: lo que muestra el editor (borrador o publicada) y su historial; renombrarlo.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  return NextResponse.json(await detalleManual(u, await idDe(ctx)));
});

export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  const id = await idDe(ctx);
  await editarManual(u, id, await leerJson(req, ManualEdicion), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
