import { NextResponse } from 'next/server';
import { requerirSesionApi, ruta } from '@/server/http';
import { fueraDeOficina } from '@/server/servicios/llaves';

// Tablero de llaves: las que no están en la oficina, primero las vencidas.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'llaves.gestionar');
  return NextResponse.json(await fueraDeOficina(u));
});
