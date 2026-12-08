import { NextResponse } from 'next/server';
import { DatosPersona } from '@/server/esquemas/crm';
import { consulta, contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { buscar, crear } from '@/server/servicios/personas';

// Búsqueda rápida (?q=) para elegir a alguien existente, y alta a mano.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'personas.ver');
  return NextResponse.json({ personas: await buscar(u, (consulta(req).q ?? '').slice(0, 80)) });
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'personas.editar');
  return NextResponse.json(await crear(u, await leerJson(req, DatosPersona), contexto(req).ip), { status: 201 });
});
