import { NextResponse } from 'next/server';
import { DatosTipo } from '@/server/esquemas/maestros';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { editarTipo } from '@/server/servicios/maestros';

// No hay DELETE: los registros usados por propiedades u oportunidades se desactivan.
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  await editarTipo(u, await idDe(ctx), await leerJson(req, DatosTipo), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
