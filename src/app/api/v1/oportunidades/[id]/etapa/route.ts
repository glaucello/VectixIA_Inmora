import { NextResponse } from 'next/server';
import { MoverOportunidad } from '@/server/esquemas/crm';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { mover } from '@/server/servicios/oportunidades';

export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  await mover(u, await idDe(ctx), await leerJson(req, MoverOportunidad), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
