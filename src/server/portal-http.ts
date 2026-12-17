import 'server-only';
import { cookies } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';
import { COOKIE_ACCESO, COOKIE_PORTAL, opcionesBorrar, opcionesPortal } from './seguridad/cookies';
import { ErrorApp } from './servicios/errores';
import { cuentaDeSesion, type CuentaPortal } from './servicios/portal';
import { sesionDesdeToken } from './servicios/sesion';

export const fijarSesionPortal = (res: NextResponse, token: string) => res.cookies.set(COOKIE_PORTAL, token, opcionesPortal());
export const borrarSesionPortal = (res: NextResponse) => res.cookies.set(COOKIE_PORTAL, '', { ...opcionesBorrar('/'), sameSite: 'lax' });

/** Cuenta del portal con sesión abierta, para páginas (Server Components). */
export async function cuentaPortalActual(): Promise<CuentaPortal | null> {
  return cuentaDeSesion((await cookies()).get(COOKIE_PORTAL)?.value);
}

/** El pedido viene de alguien del equipo con sesión abierta: sus vistas del sitio no cuentan en las estadísticas. */
export async function esDelEquipo(req: NextRequest): Promise<boolean> {
  return (await sesionDesdeToken(req.cookies.get(COOKIE_ACCESO)?.value)) !== null;
}

/** Cuenta del portal de un pedido a la API, o null si no hay sesión. */
export const cuentaDePedido = (req: NextRequest) => cuentaDeSesion(req.cookies.get(COOKIE_PORTAL)?.value);

/** Cuenta del portal de un pedido a la API, o 401. */
export async function exigirCuentaPortal(req: NextRequest): Promise<CuentaPortal> {
  const c = await cuentaDeSesion(req.cookies.get(COOKIE_PORTAL)?.value);
  if (!c) throw new ErrorApp(401, 'sin_sesion', 'Ingresá a tu cuenta.');
  return c;
}
