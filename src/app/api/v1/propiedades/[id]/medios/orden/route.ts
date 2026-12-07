import { NextResponse } from 'next/server';
import { OrdenMedios } from '@/server/esquemas/medios';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { ordenar } from '@/server/servicios/medios';

// Orden de las fotos y planos: la lista completa de ids en el orden nuevo.
export const PUT = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const { ids } = await leerJson(req, OrdenMedios);
  await ordenar(u, await idDe(ctx), ids, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
