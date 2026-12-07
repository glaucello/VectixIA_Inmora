import { NextResponse } from 'next/server';
import { CambioEstado } from '@/server/esquemas/propiedades';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { cambiarEstado } from '@/server/servicios/propiedades';

// Cambio de estado: publicar y dar de baja piden además su propio permiso (lo verifica el servicio).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  await cambiarEstado(u, await idDe(ctx), await leerJson(req, CambioEstado), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
