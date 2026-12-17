// Proxy de Next.js 16 (antes "middleware"). Hace dos cosas y nada más:
// 1) agrega la Content-Security-Policy con nonce por pedido;
// 2) si no hay un token de acceso válido, redirige a renovar la sesión o al login.
// NUNCA es el control de permisos (PLAN.md 4.6): cada página, Route Handler y servicio
// vuelve a verificar la sesión y el rol en el servidor.
import { NextResponse, type NextRequest } from 'next/server';
import { HOSTS_EMBEBIDOS } from '@/dominio/portal-busqueda';
import { COOKIE_ACCESO } from '@/server/seguridad/cookies';
import { verificarAcceso } from '@/server/seguridad/tokens';

// El login del backoffice y el portal público, que vive en la raíz: inicio, resultados, fichas y las
// cuentas de los visitantes (sesión propia, cookie inm_portal). El backoffice sigue en /panel, etc.
// También los enlaces que recibe el interesado: confirmar su visita y ver la selección que le mandaron.
const PUBLICAS = ['/login', '/portal', '/buscar', '/propiedad', '/tasar', '/visita', '/seleccion', '/mi-cuenta', '/publicar', '/comparar', '/alertas', '/sitemap.xml', '/robots.txt'];

function politicaCsp(nonce: string, https: boolean): string {
  const dev = process.env.NODE_ENV !== 'production';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // En desarrollo, el overlay de errores de Next inyecta <style> sin nonce; en producción, estricto.
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    // Atributos style="" (anchos de barras de progreso): riesgo bajo, no ejecutan código.
    "style-src-attr 'unsafe-inline'",
    // MapTiler: estilos, teselas y glifos del mapa del portal. El mapa usa un worker creado desde blob:.
    "img-src 'self' data: blob: https://api.maptiler.com",
    "font-src 'self'",
    "connect-src 'self' https://api.maptiler.com",
    "worker-src 'self' blob:",
    "child-src blob:",
    // Video y recorridos 360° embebidos en la ficha (solo estos proveedores; ver videoEmbebido).
    `frame-src ${HOSTS_EMBEBIDOS.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Solo bajo HTTPS (producción en el VPS); en http://localhost rompería los recursos propios.
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const esPublica = pathname === '/' || PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!esPublica) {
    const secreto = process.env.JWT_ACCESS_SECRET;
    const token = req.cookies.get(COOKIE_ACCESO)?.value;
    const valido = !!secreto && !!token && !!(await verificarAcceso(token, secreto));
    if (!valido) {
      // El refresh solo viaja a /api/v1/auth: ese endpoint decide si renueva o manda al login.
      const destino = new URL('/api/v1/auth/renovar', req.nextUrl);
      destino.searchParams.set('siguiente', `${pathname}${search}`);
      return NextResponse.redirect(destino, 307);
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const https = (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol.replace(':', '')) === 'https';
  const csp = politicaCsp(nonce, https);
  const cabeceras = new Headers(req.headers);
  cabeceras.set('x-nonce', nonce);
  cabeceras.set('Content-Security-Policy', csp);
  const res = NextResponse.next({ request: { headers: cabeceras } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|icon.png|sw.js|fonts|marca/|vendor/).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
