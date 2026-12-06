import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, leerJson, ruta } from '@/server/http';
import { COOKIE_MFA, opcionesMfa } from '@/server/seguridad/cookies';
import { iniciarSesion } from '@/server/servicios/auth';

const Esquema = z.object({
  email: z.string().trim().max(254),
  clave: z.string().min(1).max(200),
});

export const POST = ruta(async (req) => {
  const { email, clave } = await leerJson(req, Esquema);
  const r = await iniciarSesion(email, clave, contexto(req));
  const res = NextResponse.json({ siguiente: r.siguiente });
  res.cookies.set(COOKIE_MFA, r.tokenMfa, opcionesMfa());
  return res;
});
