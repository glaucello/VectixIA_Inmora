import { NextResponse } from 'next/server';
import { AsignarOportunidad } from '@/server/esquemas/crm';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { asignar } from '@/server/servicios/oportunidades';

export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.asignar');
  await asignar(u, await idDe(ctx), (await leerJson(req, AsignarOportunidad)).responsableId, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
