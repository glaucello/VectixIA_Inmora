import { NextResponse } from 'next/server';
import { DatosAmenity } from '@/server/esquemas/maestros';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crearAmenity } from '@/server/servicios/maestros';

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  return NextResponse.json({ id: await crearAmenity(u, await leerJson(req, DatosAmenity), contexto(req).ip) }, { status: 201 });
});
