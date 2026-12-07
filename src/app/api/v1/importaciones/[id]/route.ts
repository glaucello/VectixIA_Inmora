import { NextResponse } from 'next/server';
import { idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { detalle } from '@/server/servicios/importaciones';

// Vista previa (o resultado) de una importación, fila por fila.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.importar');
  return NextResponse.json(await detalle(u, await idDe(ctx)));
});
