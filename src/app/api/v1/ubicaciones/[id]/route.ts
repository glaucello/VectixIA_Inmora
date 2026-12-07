import { NextResponse } from 'next/server';
import { UbicacionEdicion } from '@/server/esquemas/maestros';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { editar } from '@/server/servicios/ubicaciones';

// Renombrar o desactivar (las oficiales también se pueden desactivar para que no se ofrezcan).
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  await editar(u, await idDe(ctx), await leerJson(req, UbicacionEdicion), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
