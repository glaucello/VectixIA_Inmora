import { NextResponse } from 'next/server';
import { contexto, leerJson, ruta } from '@/server/http';
import { ConToken } from '@/server/esquemas/portal';
import { fijarSesionPortal } from '@/server/portal-http';
import { verificarEmail } from '@/server/servicios/portal';

export const POST = ruta(async (req) => {
  const { token } = await leerJson(req, ConToken);
  const sesion = await verificarEmail(token, contexto(req));
  const res = NextResponse.json({ ok: true });
  fijarSesionPortal(res, sesion);
  return res;
});
