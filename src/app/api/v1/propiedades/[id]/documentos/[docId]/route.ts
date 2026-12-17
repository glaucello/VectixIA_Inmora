import { NextResponse } from 'next/server';
import { contexto, numeroDeUrl, requerirSesionApi, respuestaArchivo, ruta } from '@/server/http';
import { borrarDocumento, leerDocumento } from '@/server/servicios/propietarios';

type Ctx = { params: Promise<{ id: string; docId: string }> };
const ids = async (ctx: Ctx) => {
  const p = await ctx.params;
  return [numeroDeUrl(p.id), numeroDeUrl(p.docId)] as const;
};

export const GET = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.documentos');
  const [id, docId] = await ids(ctx);
  return respuestaArchivo(await leerDocumento({ usuario: u }, id, docId));
});

export const DELETE = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.documentos');
  const [id, docId] = await ids(ctx);
  await borrarDocumento({ usuario: u }, id, docId, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
