import { NextResponse } from 'next/server';
import { DatosMatriculado } from '@/server/esquemas/inmobiliaria';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { guardarMatriculado } from '@/server/servicios/inmobiliaria';

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'configuracion.editar');
  return NextResponse.json({ id: await guardarMatriculado(u, null, await leerJson(req, DatosMatriculado), contexto(req).ip) }, { status: 201 });
});
