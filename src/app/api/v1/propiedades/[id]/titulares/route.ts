import { NextResponse } from 'next/server';
import { NuevoTitular } from '@/server/esquemas/titulares';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { agregar } from '@/server/servicios/titulares';

// Sumar un titular (persona del CRM) a la propiedad.
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  await agregar(u, await idDe(ctx), await leerJson(req, NuevoTitular), contexto(req).ip);
  return NextResponse.json({ ok: true }, { status: 201 });
});
