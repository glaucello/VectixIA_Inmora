import { NextResponse } from 'next/server';
import { contexto, leerJson, ruta } from '@/server/http';
import { Ingreso } from '@/server/esquemas/portal';
import { fijarSesionPortal } from '@/server/portal-http';
import { ingresar } from '@/server/servicios/portal';

export const POST = ruta(async (req) => {
  const { email, clave } = await leerJson(req, Ingreso);
  const sesion = await ingresar(email, clave, contexto(req));
  const res = NextResponse.json({ ok: true });
  fijarSesionPortal(res, sesion);
  return res;
});
