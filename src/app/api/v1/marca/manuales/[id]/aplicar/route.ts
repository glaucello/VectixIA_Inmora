import { NextResponse } from 'next/server';
import { contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { aplicar } from '@/server/servicios/marca';

// Aplicar el manual a todo el sistema (el que estaba aplicado deja de estarlo).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.publicar');
  await aplicar(u, await idDe(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
