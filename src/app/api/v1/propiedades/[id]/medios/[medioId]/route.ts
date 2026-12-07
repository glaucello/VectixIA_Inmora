import { NextResponse } from 'next/server';
import { EdicionMedio } from '@/server/esquemas/medios';
import { contexto, leerJson, numeroDeUrl, requerirSesionApi, ruta } from '@/server/http';
import { borrar, editar } from '@/server/servicios/medios';

type Ctx = { params: Promise<{ id: string; medioId: string }> };
const ids = async (ctx: Ctx) => {
  const p = await ctx.params;
  return [numeroDeUrl(p.id), numeroDeUrl(p.medioId)] as const;
};

// Una foto o plano: texto alternativo, elegirla de portada o borrarla.
export const PATCH = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const [id, medioId] = await ids(ctx);
  await editar(u, id, medioId, await leerJson(req, EdicionMedio), contexto(req).ip);
  return NextResponse.json({ ok: true });
});

export const DELETE = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const [id, medioId] = await ids(ctx);
  await borrar(u, id, medioId, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
