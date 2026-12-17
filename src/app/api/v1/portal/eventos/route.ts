import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, leerJson, ruta } from '@/server/http';
import { esDelEquipo } from '@/server/portal-http';
import { registrarEvento, TIPOS_EVENTO } from '@/server/servicios/portal-busqueda';

const Evento = z.object({ tipo: z.enum(TIPOS_EVENTO), propiedadId: z.number().int().positive(), origen: z.string().max(60).nullish() }).strict();

// Vista de ficha y clics de contacto, para las estadísticas de la propiedad. Sin datos personales.
// Lo que hace el equipo con sesión abierta no cuenta (revisar una ficha no es interés de un cliente).
export const POST = ruta(async (req) => {
  const e = await leerJson(req, Evento);
  if (!(await esDelEquipo(req))) await registrarEvento(e.tipo, e.propiedadId, contexto(req), e.origen ?? null);
  return new NextResponse(null, { status: 204 });
});
