import { NextResponse } from 'next/server';
import { Ubicacion } from '@/server/esquemas/propiedades';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { ubicar } from '@/server/servicios/propiedades';

// Pin exacto de la propiedad (privado); el portal muestra el punto público que se calcula a partir de él.
export const PUT = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  await ubicar(u, await idDe(ctx), await leerJson(req, Ubicacion), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
