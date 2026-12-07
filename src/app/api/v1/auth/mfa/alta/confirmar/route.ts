import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, fijarCookiesSesion, leerJson, ruta } from '@/server/http';
import { COOKIE_MFA } from '@/server/seguridad/cookies';
import { confirmarAltaMfa } from '@/server/servicios/auth';
import { inicioPara } from '@/server/servicios/permisos';
import { sesionDesdeToken } from '@/server/servicios/sesion';

const Esquema = z.object({ codigo: z.string().trim().regex(/^\d{6}$/, 'El código tiene 6 números.') });

export const POST = ruta(async (req) => {
  const { codigo } = await leerJson(req, Esquema);
  const r = await confirmarAltaMfa(req.cookies.get(COOKIE_MFA)?.value, codigo, contexto(req));
  const u = await sesionDesdeToken(r.acceso);
  // Los códigos de recuperación se muestran UNA sola vez; en la base quedan solo sus hashes.
  const res = NextResponse.json({ ok: true, codigosRecuperacion: r.codigosRecuperacion, destino: u ? inicioPara(u) : '/panel' });
  fijarCookiesSesion(res, r);
  return res;
});
