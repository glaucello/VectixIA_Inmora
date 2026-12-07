import { NextResponse, type NextRequest } from 'next/server';
import { contexto } from '@/server/http';
import { fijarSesionPortal } from '@/server/portal-http';
import { COOKIE_GOOGLE, opcionesGoogle } from '@/server/seguridad/cookies';
import { ErrorApp } from '@/server/servicios/errores';
import { completar } from '@/server/servicios/google';
import { ingresarConGoogle } from '@/server/servicios/portal';

// Vuelta desde Google. Es una navegación del navegador: siempre redirige (a donde iba la persona,
// o a la pantalla de ingreso con el motivo), nunca muestra JSON. La cookie temporal se borra.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  let destino: string;
  let sesion: string | null = null;
  try {
    const r = await completar({ code: q.get('code'), state: q.get('state'), error: q.get('error') }, req.cookies.get(COOKIE_GOOGLE)?.value);
    sesion = await ingresarConGoogle(r.datos, contexto(req));
    destino = r.destino;
  } catch (e) {
    if (!(e instanceof ErrorApp)) console.error('[google] error inesperado', e);
    destino = `/portal/ingresar?google=${e instanceof ErrorApp ? e.codigo : 'interno'}`;
  }
  const res = NextResponse.redirect(new URL(destino, req.nextUrl), 303);
  if (sesion) fijarSesionPortal(res, sesion);
  res.cookies.set(COOKIE_GOOGLE, '', { ...opcionesGoogle(), maxAge: 0 });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
