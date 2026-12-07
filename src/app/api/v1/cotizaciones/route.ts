import { NextResponse } from 'next/server';
import { requerirSesionApi, ruta } from '@/server/http';
import { resumen } from '@/server/servicios/cotizaciones';

// Dólar MEP vigente y las últimas cotizaciones (lo usan los reportes y la pantalla de maestros).
export const GET = ruta(async (req) => {
  await requerirSesionApi(req);
  return NextResponse.json(await resumen());
});
