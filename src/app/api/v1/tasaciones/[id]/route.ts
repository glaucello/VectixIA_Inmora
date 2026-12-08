import { NextResponse } from 'next/server';
import { AccionTasacion } from '@/server/esquemas/tasaciones';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { cancelar, detalle, guardarValores, reprogramar } from '@/server/servicios/tasaciones';

export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  return NextResponse.json(await detalle(u, await idDe(ctx)));
});

// Guardar los valores, reprogramar la visita o cancelar.
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  const id = await idDe(ctx);
  const a = await leerJson(req, AccionTasacion);
  const ip = contexto(req).ip;
  if (a.accion === 'valores') {
    const { accion: _a, ...d } = a;
    await guardarValores(u, id, d, ip);
  } else if (a.accion === 'reprogramar') {
    await reprogramar(u, id, a, ip);
  } else {
    await cancelar(u, id, a.motivo, ip);
  }
  return NextResponse.json(await detalle(u, id));
});
