import 'server-only';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { COOKIE_PORTAL, opcionesBorrar, opcionesPortal } from './seguridad/cookies';
import { cuentaDeSesion, type CuentaPortal } from './servicios/portal';

export const fijarSesionPortal = (res: NextResponse, token: string) => res.cookies.set(COOKIE_PORTAL, token, opcionesPortal());
export const borrarSesionPortal = (res: NextResponse) => res.cookies.set(COOKIE_PORTAL, '', { ...opcionesBorrar('/'), sameSite: 'lax' });

/** Cuenta del portal con sesión abierta, para páginas (Server Components). */
export async function cuentaPortalActual(): Promise<CuentaPortal | null> {
  return cuentaDeSesion((await cookies()).get(COOKIE_PORTAL)?.value);
}
