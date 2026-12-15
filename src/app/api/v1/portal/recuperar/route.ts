import { NextResponse } from 'next/server';
import { contexto, leerJson, ruta } from '@/server/http';
import { SoloEmail } from '@/server/esquemas/portal';
import { pedirRecuperacion } from '@/server/servicios/portal';

export const POST = ruta(async (req) => {
  const { email } = await leerJson(req, SoloEmail);
  await pedirRecuperacion(email, contexto(req).ip);
  return NextResponse.json({ ok: true }, { status: 202 });
});
