import { NextResponse } from 'next/server';
import { AccionAutorizacion } from '@/server/esquemas/autorizaciones';
import { contexto, leerJson, numeroDeUrl, requerirSesionApi, ruta } from '@/server/http';
import { editar, renovar, revocar } from '@/server/servicios/autorizaciones';

type Ctx = { params: Promise<{ id: string; autId: string }> };

// Una autorización: corregirla, renovarla o revocarla.
export const POST = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const p = await ctx.params;
  const [id, autId] = [numeroDeUrl(p.id), numeroDeUrl(p.autId)];
  const a = await leerJson(req, AccionAutorizacion);
  const ip = contexto(req).ip;
  if (a.accion === 'corregir') await editar(u, id, autId, a.datos, ip);
  else if (a.accion === 'renovar') return NextResponse.json(await renovar(u, id, autId, a.datos, ip), { status: 201 });
  else await revocar(u, id, autId, ip);
  return NextResponse.json({ ok: true });
});
