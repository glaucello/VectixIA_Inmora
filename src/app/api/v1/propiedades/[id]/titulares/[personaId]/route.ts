import { NextResponse } from 'next/server';
import { EdicionTitular } from '@/server/esquemas/titulares';
import { contexto, leerJson, numeroDeUrl, requerirSesionApi, ruta } from '@/server/http';
import { editar, quitar } from '@/server/servicios/titulares';

type Ctx = { params: Promise<{ id: string; personaId: string }> };
const ids = async (ctx: Ctx) => {
  const p = await ctx.params;
  return [numeroDeUrl(p.id), numeroDeUrl(p.personaId)] as const;
};

// Un titular: porcentaje, elegirlo como principal o quitarlo.
export const PATCH = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const [id, personaId] = await ids(ctx);
  await editar(u, id, personaId, await leerJson(req, EdicionTitular), contexto(req).ip);
  return NextResponse.json({ ok: true });
});

export const DELETE = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const [id, personaId] = await ids(ctx);
  await quitar(u, id, personaId, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
