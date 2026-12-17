import 'server-only';
import { cookies } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';
import { COOKIE_PORTAL, opcionesBorrar, opcionesPortal } from './seguridad/cookies';
import { ErrorApp } from './servicios/errores';
import { cuentaDeSesion, type CuentaPortal } from './servicios/portal';

export const fijarSesionPortal = (res: NextResponse, token: string) => res.cookies.set(COOKIE_PORTAL, token, opcionesPortal());
export const borrarSesionPortal = (res: NextResponse) => res.cookies.set(COOKIE_PORTAL, '', { ...opcionesBorrar('/'), sameSite: 'lax' });

/** Cuenta del portal con sesión abierta, para páginas (Server Components). */
export async function cuentaPortalActual(): Promise<CuentaPortal | null> {
  return cuentaDeSesion((await cookies()).get(COOKIE_PORTAL)?.value);
}

/** Cuenta del portal de un pedido a la API, o 401. */
export async function exigirCuentaPortal(req: NextRequest): Promise<CuentaPortal> {
  const c = await cuentaDeSesion(req.cookies.get(COOKIE_PORTAL)?.value);
  if (!c) throw new ErrorApp(401, 'sin_sesion', 'Ingresá a tu cuenta.');
  return c;
}
