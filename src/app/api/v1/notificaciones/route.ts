import { NextResponse } from 'next/server';
import { requerirSesionApi, ruta } from '@/server/http';
import { ultimas } from '@/server/servicios/notificaciones';

// Campana: los últimos avisos de quien pregunta y cuántos no leyó.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req);
  return NextResponse.json(await ultimas(u));
});
