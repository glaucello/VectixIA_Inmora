import { NextResponse } from 'next/server';
import { ClaveNueva } from '@/server/esquemas/cuenta';
import { contexto, leerJson, ruta } from '@/server/http';
import { COOKIE_MFA } from '@/server/seguridad/cookies';
import { elegirClave } from '@/server/servicios/auth';

// Paso del login para quien entra con contraseña temporal: elige la suya antes del segundo factor.
export const POST = ruta(async (req) => {
  const { nueva } = await leerJson(req, ClaveNueva);
  return NextResponse.json(await elegirClave(req.cookies.get(COOKIE_MFA)?.value, nueva, contexto(req)));
});
