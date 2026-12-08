import { NextResponse } from 'next/server';
import { RespuestaVisita } from '@/server/esquemas/agenda';
import { contexto, leerJson, ruta } from '@/server/http';
import { responder } from '@/server/servicios/visitas';

// El interesado confirma o cancela su visita desde el enlace del correo (sin sesión).
type ConToken = { params: Promise<{ token: string }> };

export const POST = ruta<ConToken>(async (req, ctx) => {
  const { token } = await ctx.params;
  return NextResponse.json(await responder(token, (await leerJson(req, RespuestaVisita)).accion, contexto(req)));
});
