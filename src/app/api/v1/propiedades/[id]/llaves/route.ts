import { NextResponse } from 'next/server';
import { DatosLlave } from '@/server/esquemas/medios';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { crear, deLaPropiedad } from '@/server/servicios/llaves';

// Llaveros de la propiedad con su estado y últimos movimientos; alta de un llavero.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.ver');
  return NextResponse.json(await deLaPropiedad(u, await idDe(ctx)));
});

export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'llaves.gestionar');
  return NextResponse.json(await crear(u, await idDe(ctx), await leerJson(req, DatosLlave), contexto(req).ip), { status: 201 });
});
