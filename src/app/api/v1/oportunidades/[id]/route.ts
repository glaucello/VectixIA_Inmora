import { NextResponse } from 'next/server';
import { EditarOportunidad } from '@/server/esquemas/crm';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { editar } from '@/server/servicios/oportunidades';

export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  await editar(u, await idDe(ctx), await leerJson(req, EditarOportunidad), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
