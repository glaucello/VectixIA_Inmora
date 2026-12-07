import { NextResponse } from 'next/server';
import { contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { cancelar } from '@/server/servicios/importaciones';

// Descarta una vista previa sin importar nada.
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.importar');
  await cancelar(u, await idDe(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
