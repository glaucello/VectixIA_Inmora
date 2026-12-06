import { NextResponse } from 'next/server';
import { contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { publicar } from '@/server/servicios/marca';

// Publicar el borrador. Si el manual está aplicado, el cambio se ve en todo el sistema.
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.publicar');
  await publicar(u, await idDe(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
