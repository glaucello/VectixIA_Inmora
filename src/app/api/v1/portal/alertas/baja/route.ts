import { NextResponse } from 'next/server';
import { z } from 'zod';
import { leerJson, ruta } from '@/server/http';
import { pausarPorEnlace } from '@/server/servicios/cuenta-buscador';

const Baja = z.object({ a: z.number().int().positive(), f: z.string().min(10).max(64) }).strict();

// "Dejar de recibir esta alerta" desde el correo: con la firma del enlace, sin sesión.
export const POST = ruta(async (req) => {
  const d = await leerJson(req, Baja);
  await pausarPorEnlace(d.a, d.f);
  return new NextResponse(null, { status: 204 });
});
