import { NextResponse } from 'next/server';
import { ruta } from '@/server/http';
import { COOKIE_GOOGLE, opcionesGoogle } from '@/server/seguridad/cookies';
import { clienteGoogle, iniciar } from '@/server/servicios/google';

// Botón "Continuar con Google": guarda state, nonce y PKCE en una cookie corta y manda a Google.
export const GET = ruta(async (req) => {
  const c = clienteGoogle();
  // Google vuelve a la dirección de APP_URL: si se entró por otro host (localhost vs 127.0.0.1, o
  // sin www), primero se pasa a ese, para que la cookie temporal viaje a la vuelta.
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (c && host && host !== new URL(c.base).host) {
    return NextResponse.redirect(`${c.base}${req.nextUrl.pathname}${req.nextUrl.search}`, 302);
  }
  const { url, cookie } = iniciar(req.nextUrl.searchParams.get('siguiente'), c);
  const res = NextResponse.redirect(url, 302);
  res.cookies.set(COOKIE_GOOGLE, cookie, opcionesGoogle());
  return res;
});
