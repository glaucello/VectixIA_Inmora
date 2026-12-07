import { NextResponse } from 'next/server';
import { contexto, requerirSesionApi, ruta } from '@/server/http';
import { actualizarAhora } from '@/server/servicios/cotizaciones';

// Consulta las fuentes en el momento (además de la actualización diaria del worker).
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  return NextResponse.json(await actualizarAhora(u, contexto(req).ip));
});
