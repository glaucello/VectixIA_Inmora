import { NextResponse } from 'next/server';
import { requerirSesionApi, ruta } from '@/server/http';
import { leer } from '@/server/servicios/maestros';

// Tipos de propiedad, características y motivos: los leen todos los formularios (solo hace falta sesión).
export const GET = ruta(async (req) => {
  await requerirSesionApi(req);
  return NextResponse.json(await leer());
});
