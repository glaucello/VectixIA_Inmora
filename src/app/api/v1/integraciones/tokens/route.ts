import { NextResponse } from 'next/server';
import { TokenNuevo } from '@/server/esquemas/crm';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crearToken, listarTokens } from '@/server/servicios/entrada';

export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'integraciones.gestionar');
  return NextResponse.json({ tokens: await listarTokens(u) });
});

/** El token completo viaja una sola vez, en esta respuesta. */
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'integraciones.gestionar');
  return NextResponse.json(await crearToken(u, await leerJson(req, TokenNuevo), contexto(req).ip), { status: 201 });
});
