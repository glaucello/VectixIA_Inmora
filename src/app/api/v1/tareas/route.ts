import { NextResponse } from 'next/server';
import { NuevaTarea } from '@/server/esquemas/crm';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crear } from '@/server/servicios/tareas';

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'oportunidades.ver');
  return NextResponse.json(await crear(u, await leerJson(req, NuevaTarea), contexto(req).ip), { status: 201 });
});
