import { NextResponse } from 'next/server';
import { ruta } from '@/server/http';
import { COOKIE_PORTAL } from '@/server/seguridad/cookies';
import { ErrorApp } from '@/server/servicios/errores';
import { cuentaDeSesion } from '@/server/servicios/portal';

export const GET = ruta(async (req) => {
  const cuenta = await cuentaDeSesion(req.cookies.get(COOKIE_PORTAL)?.value);
  if (!cuenta) throw new ErrorApp(401, 'sin_sesion', 'Ingresá a tu cuenta.');
  return NextResponse.json({ cuenta });
});
