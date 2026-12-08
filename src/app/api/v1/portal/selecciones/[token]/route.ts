import { NextResponse } from 'next/server';
import { ReaccionSeleccion } from '@/server/esquemas/agenda';
import { contexto, leerJson, ruta } from '@/server/http';
import { reaccionar } from '@/server/servicios/enviadas';

// El interesado marca qué le interesa de la selección que le mandaron (sin sesión).
type ConToken = { params: Promise<{ token: string }> };

export const POST = ruta<ConToken>(async (req, ctx) => {
  const { token } = await ctx.params;
  await reaccionar(token, await leerJson(req, ReaccionSeleccion), contexto(req));
  return NextResponse.json({ ok: true });
});
