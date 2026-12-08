import { NextResponse } from 'next/server';
import { MarcarLeidas } from '@/server/esquemas/crm';
import { leerJson, requerirSesionApi, ruta } from '@/server/http';
import { marcarLeidas } from '@/server/servicios/notificaciones';

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req);
  await marcarLeidas(u, (await leerJson(req, MarcarLeidas)).ids);
  return NextResponse.json({ ok: true });
});
