import { NextResponse } from 'next/server';
import { Archivado } from '@/server/esquemas/marca';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { archivar } from '@/server/servicios/marca';

// Archivar o recuperar un manual (el aplicado no se archiva).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  const id = await idDe(ctx);
  await archivar(u, id, (await leerJson(req, Archivado)).archivado, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
