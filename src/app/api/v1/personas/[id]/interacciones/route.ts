import { NextResponse } from 'next/server';
import { NuevaInteraccion } from '@/server/esquemas/crm';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { registrarInteraccion } from '@/server/servicios/personas';

export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'personas.ver');
  return NextResponse.json(await registrarInteraccion(u, await idDe(ctx), await leerJson(req, NuevaInteraccion), contexto(req).ip), { status: 201 });
});
