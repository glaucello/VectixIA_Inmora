import { NextResponse } from 'next/server';
import { ruta } from '@/server/http';
import { borrarSesionPortal } from '@/server/portal-http';
import { COOKIE_PORTAL } from '@/server/seguridad/cookies';
import { salir } from '@/server/servicios/portal';

export const POST = ruta(async (req) => {
  await salir(req.cookies.get(COOKIE_PORTAL)?.value);
  const res = NextResponse.json({ ok: true });
  borrarSesionPortal(res);
  return res;
});
