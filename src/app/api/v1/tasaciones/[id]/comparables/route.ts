import { NextResponse } from 'next/server';
import { NuevoComparable } from '@/server/esquemas/tasaciones';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { agregarComparable, candidatos } from '@/server/servicios/tasaciones';

// Propiedades de la cartera que sirven de comparable.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  return NextResponse.json({ candidatos: await candidatos(u, await idDe(ctx)) });
});

// Sumar un comparable de la cartera o externo (portal, colega).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  return NextResponse.json(await agregarComparable(u, await idDe(ctx), await leerJson(req, NuevoComparable), contexto(req).ip), { status: 201 });
});
