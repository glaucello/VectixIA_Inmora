import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, fijarCookiesSesion, leerJson, ruta } from '@/server/http';
import { COOKIE_MFA } from '@/server/seguridad/cookies';
import { verificarSegundoFactor } from '@/server/servicios/auth';
import { inicioPara } from '@/server/servicios/permisos';
import { sesionDesdeToken } from '@/server/servicios/sesion';

const Esquema = z.union([
  z.object({ codigo: z.string().trim().regex(/^\d{6}$/, 'El código tiene 6 números.') }),
  z.object({ codigoRecuperacion: z.string().trim().min(10).max(20) }),
]);

export const POST = ruta(async (req) => {
  const datos = await leerJson(req, Esquema);
  const tokens = await verificarSegundoFactor(req.cookies.get(COOKIE_MFA)?.value, datos, contexto(req));
  const u = await sesionDesdeToken(tokens.acceso);
  const res = NextResponse.json({ ok: true, destino: u ? inicioPara(u) : '/panel' });
  fijarCookiesSesion(res, tokens);
  return res;
});
