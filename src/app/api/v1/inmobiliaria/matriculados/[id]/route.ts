import { NextResponse } from 'next/server';
import { DatosMatriculado } from '@/server/esquemas/inmobiliaria';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { guardarMatriculado } from '@/server/servicios/inmobiliaria';

// No hay DELETE: un corredor que se va se desactiva (figura en documentos ya emitidos).
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'configuracion.editar');
  await guardarMatriculado(u, await idDe(ctx), await leerJson(req, DatosMatriculado), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
