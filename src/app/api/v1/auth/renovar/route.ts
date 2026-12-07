import { NextResponse, type NextRequest } from 'next/server';
import { borrarCookiesSesion, contexto, fijarCookiesSesion, ruta } from '@/server/http';
import { COOKIE_REFRESH } from '@/server/seguridad/cookies';
import { renovarSesion } from '@/server/servicios/auth';
import { noAutenticado } from '@/server/servicios/errores';

/** Solo rutas internas: evita usar este endpoint como redirección abierta. */
function destinoSeguro(valor: string | null): string {
  if (!valor || !valor.startsWith('/') || valor.startsWith('//') || valor.startsWith('/\\')) return '/panel';
  return valor;
}

// Desde el navegador (fetch): rota el refresh y responde JSON.
export const POST = ruta(async (req) => {
  const tokens = await renovarSesion(req.cookies.get(COOKIE_REFRESH)?.value, contexto(req));
  if (!tokens) {
    const e = noAutenticado();
    const res = NextResponse.json({ error: { codigo: e.codigo, mensaje: e.message } }, { status: 401 });
    borrarCookiesSesion(res);
    return res;
  }
  const res = NextResponse.json({ ok: true });
  fijarCookiesSesion(res, tokens);
  return res;
});

// Desde el proxy: cuando el token de acceso venció al navegar, renueva y vuelve a la página pedida.
export async function GET(req: NextRequest) {
  const siguiente = destinoSeguro(req.nextUrl.searchParams.get('siguiente'));
  let tokens = null;
  try {
    tokens = await renovarSesion(req.cookies.get(COOKIE_REFRESH)?.value, contexto(req));
  } catch (e) {
    console.error('[auth] error al renovar', e);
  }
  const res = NextResponse.redirect(new URL(tokens ? siguiente : '/login', req.nextUrl), 303);
  res.headers.set('Cache-Control', 'no-store');
  if (tokens) fijarCookiesSesion(res, tokens);
  else borrarCookiesSesion(res);
  return res;
}
