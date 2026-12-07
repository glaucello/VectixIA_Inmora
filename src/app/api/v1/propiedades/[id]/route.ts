import { NextResponse } from 'next/server';
import { DatosPropiedad } from '@/server/esquemas/propiedades';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { detalle, editar } from '@/server/servicios/propiedades';

// Ficha completa con historial de estados y precios; edición.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.ver');
  return NextResponse.json(await detalle(u, await idDe(ctx)));
});

export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  await editar(u, await idDe(ctx), await leerJson(req, DatosPropiedad), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
