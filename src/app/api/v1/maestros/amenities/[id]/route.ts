import { NextResponse } from 'next/server';
import { DatosAmenity } from '@/server/esquemas/maestros';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { editarAmenity } from '@/server/servicios/maestros';

// No hay DELETE: los registros usados por propiedades u oportunidades se desactivan.
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  await editarAmenity(u, await idDe(ctx), await leerJson(req, DatosAmenity), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
