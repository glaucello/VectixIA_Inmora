import { NextResponse } from 'next/server';
import { contexto, numeroDeUrl, respuestaArchivo, ruta } from '@/server/http';
import { exigirCuentaPortal } from '@/server/portal-http';
import { borrarDocumento, idDeMiPropiedad, leerDocumento } from '@/server/servicios/propietarios';

type Ctx = { params: Promise<{ codigo: string; docId: string }> };

export const GET = ruta<Ctx>(async (req, ctx) => {
  const cuenta = await exigirCuentaPortal(req);
  const p = await ctx.params;
  return respuestaArchivo(await leerDocumento({ cuenta }, await idDeMiPropiedad(cuenta, p.codigo), numeroDeUrl(p.docId)));
});

export const DELETE = ruta<Ctx>(async (req, ctx) => {
  const cuenta = await exigirCuentaPortal(req);
  const p = await ctx.params;
  await borrarDocumento({ cuenta }, await idDeMiPropiedad(cuenta, p.codigo), numeroDeUrl(p.docId), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
