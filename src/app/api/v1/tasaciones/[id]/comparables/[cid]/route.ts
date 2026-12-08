import { NextResponse } from 'next/server';
import { AjusteComparable } from '@/server/esquemas/tasaciones';
import { contexto, leerJson, numeroDeUrl, requerirSesionApi, ruta } from '@/server/http';
import { ajustarComparable, quitarComparable } from '@/server/servicios/tasaciones';

type Ctx = { params: Promise<{ id: string; cid: string }> };

export const PATCH = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  const { id, cid } = await ctx.params;
  await ajustarComparable(u, numeroDeUrl(id), numeroDeUrl(cid), (await leerJson(req, AjusteComparable)).ajustePct);
  return NextResponse.json({ ok: true });
});

export const DELETE = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  const { id, cid } = await ctx.params;
  await quitarComparable(u, numeroDeUrl(id), numeroDeUrl(cid), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
