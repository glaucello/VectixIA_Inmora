import { NextResponse } from 'next/server';
import { contexto, leerJson, ruta } from '@/server/http';
import { NuevaClave } from '@/server/esquemas/portal';
import { fijarSesionPortal } from '@/server/portal-http';
import { confirmarRecuperacion } from '@/server/servicios/portal';

export const POST = ruta(async (req) => {
  const { token, clave } = await leerJson(req, NuevaClave);
  const sesion = await confirmarRecuperacion(token, clave, contexto(req));
  const res = NextResponse.json({ ok: true });
  fijarSesionPortal(res, sesion);
  return res;
});
