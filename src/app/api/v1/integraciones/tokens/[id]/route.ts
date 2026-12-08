import { NextResponse } from 'next/server';
import { contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { revocarToken } from '@/server/servicios/entrada';

export const DELETE = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'integraciones.gestionar');
  await revocarToken(u, await idDe(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
