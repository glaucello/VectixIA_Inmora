import { NextResponse } from 'next/server';
import { DatosTipo } from '@/server/esquemas/maestros';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crearTipo } from '@/server/servicios/maestros';

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  return NextResponse.json({ id: await crearTipo(u, await leerJson(req, DatosTipo), contexto(req).ip) }, { status: 201 });
});
