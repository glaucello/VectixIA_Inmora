import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, leerJson, ruta } from '@/server/http';
import { cuentaDePedido, esDelEquipo } from '@/server/portal-http';
import { registrarEvento, TIPOS_EVENTO } from '@/server/servicios/portal-busqueda';
import { esDuenoDe } from '@/server/servicios/propietarios';

const Evento = z.object({ tipo: z.enum(TIPOS_EVENTO), propiedadId: z.number().int().positive(), origen: z.string().max(60).nullish() }).strict();

// Vista de ficha y clics de contacto, para las estadísticas de la propiedad. Sin datos personales.
// Lo que hace el equipo con sesión abierta no cuenta (revisar una ficha no es interés de un cliente),
// ni el dueño mirando su propia propiedad.
export const POST = ruta(async (req) => {
  const e = await leerJson(req, Evento);
  if (await esDelEquipo(req)) return new NextResponse(null, { status: 204 });
  const cuenta = await cuentaDePedido(req);
  if (cuenta && (await esDuenoDe(cuenta, e.propiedadId))) return new NextResponse(null, { status: 204 });
  await registrarEvento(e.tipo, e.propiedadId, contexto(req), e.origen ?? null);
  return new NextResponse(null, { status: 204 });
});
