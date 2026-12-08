import { NextResponse } from 'next/server';
import { NuevaOportunidad } from '@/server/esquemas/crm';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crear } from '@/server/servicios/oportunidades';

// "+ Oportunidad" del tablero: carga manual de una consulta (persona nueva o existente).
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  return NextResponse.json(await crear(u, await leerJson(req, NuevaOportunidad), contexto(req).ip), { status: 201 });
});
