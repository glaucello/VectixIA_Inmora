import { NextResponse } from 'next/server';
import { DatosMotivo } from '@/server/esquemas/maestros';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crearMotivo } from '@/server/servicios/maestros';

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  return NextResponse.json({ id: await crearMotivo(u, await leerJson(req, DatosMotivo), contexto(req).ip) }, { status: 201 });
});
