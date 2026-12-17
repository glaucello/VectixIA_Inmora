import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, leerJson, ruta } from '@/server/http';
import { registrarSinResultado } from '@/server/servicios/cuenta-buscador';

const Cuerpo = z.object({ consulta: z.string().max(2000) }).strict();

// Búsqueda del sitio que no encontró nada (demanda sin oferta). Sin datos personales; siempre 204.
export const POST = ruta(async (req) => {
  const d = await leerJson(req, Cuerpo);
  await registrarSinResultado(d.consulta, contexto(req));
  return new NextResponse(null, { status: 204 });
});
