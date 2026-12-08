import { NextResponse } from 'next/server';
import { DatosPersona } from '@/server/esquemas/crm';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { editar } from '@/server/servicios/personas';

export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'personas.editar');
  await editar(u, await idDe(ctx), await leerJson(req, DatosPersona), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
