import { NextResponse } from 'next/server';
import { CotizacionManual, QuitarManual } from '@/server/esquemas/maestros';
import { consulta, contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { cargarManual, quitarManual } from '@/server/servicios/cotizaciones';

// Corrección manual del MEP de un día (manda sobre la automática de ese día).
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  await cargarManual(u, await leerJson(req, CotizacionManual), contexto(req).ip);
  return NextResponse.json({ ok: true });
});

export const DELETE = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  // DELETE ?fecha=AAAA-MM-DD: vuelve a regir la automática de ese día.
  await quitarManual(u, QuitarManual.parse({ fecha: consulta(req).fecha }).fecha, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
