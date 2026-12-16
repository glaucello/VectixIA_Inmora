import { NextResponse } from 'next/server';
import { contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { duplicar } from '@/server/servicios/propiedades';

// Copia de la propiedad como borrador nuevo (sin fotos, llaves ni autorizaciones).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.crear');
  return NextResponse.json(await duplicar(u, await idDe(ctx), contexto(req).ip), { status: 201 });
});
