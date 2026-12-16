import { NextResponse } from 'next/server';
import { AccionMasiva } from '@/server/esquemas/propiedades';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { accionMasiva } from '@/server/servicios/propiedades';

// La misma acción (estado o responsable) sobre varias propiedades del listado. Cada una se procesa
// con sus permisos; la respuesta dice cuántas se cambiaron y por qué no las demás.
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const { ids, cambio } = await leerJson(req, AccionMasiva);
  return NextResponse.json(await accionMasiva(u, ids, cambio, contexto(req).ip));
});
