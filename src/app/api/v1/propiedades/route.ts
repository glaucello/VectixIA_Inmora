import { NextResponse } from 'next/server';
import { DatosPropiedad, FiltrosPropiedades } from '@/server/esquemas/propiedades';
import { consulta, contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crear, listar } from '@/server/servicios/propiedades';

// Cartera: listado con filtros (según el alcance de cada uno) y alta.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'propiedades.ver');
  return NextResponse.json(await listar(u, FiltrosPropiedades.parse(consulta(req))));
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'propiedades.crear');
  return NextResponse.json(await crear(u, await leerJson(req, DatosPropiedad), contexto(req).ip), { status: 201 });
});
