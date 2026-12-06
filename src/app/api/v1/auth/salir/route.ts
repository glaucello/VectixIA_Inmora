import { NextResponse } from 'next/server';
import { config } from '@/server/config';
import { borrarCookiesSesion, contexto, ruta } from '@/server/http';
import { COOKIE_ACCESO, COOKIE_REFRESH } from '@/server/seguridad/cookies';
import { verificarAcceso } from '@/server/seguridad/tokens';
import { cerrarSesion } from '@/server/servicios/auth';

// Cierra la sesión: revoca la familia de refresh tokens en MySQL y borra las cookies.
export const POST = ruta(async (req) => {
  const acceso = req.cookies.get(COOKIE_ACCESO)?.value;
  const datos = acceso ? await verificarAcceso(acceso, config().JWT_ACCESS_SECRET) : null;
  await cerrarSesion(datos?.sesionId ?? null, req.cookies.get(COOKIE_REFRESH)?.value, contexto(req));
  const res = NextResponse.json({ ok: true });
  borrarCookiesSesion(res);
  return res;
});
