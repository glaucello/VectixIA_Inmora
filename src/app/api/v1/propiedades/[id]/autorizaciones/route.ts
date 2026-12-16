import { NextResponse } from 'next/server';
import { DatosAutorizacion } from '@/server/esquemas/autorizaciones';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { crear } from '@/server/servicios/autorizaciones';

// Alta de una autorización firmada por el propietario (el PDF se sube aparte).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  return NextResponse.json(await crear(u, await idDe(ctx), await leerJson(req, DatosAutorizacion), contexto(req).ip), { status: 201 });
});
