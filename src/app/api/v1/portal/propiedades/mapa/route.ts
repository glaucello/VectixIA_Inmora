import { NextResponse } from 'next/server';
import { filtrosDeQuery } from '@/dominio/portal-busqueda';
import { ruta } from '@/server/http';
import { mapa } from '@/server/servicios/portal-busqueda';

// Puntos del mapa (GeoJSON) con los filtros de la búsqueda, sin la zona ni la página: el mapa muestra todo.
export const GET = ruta(async (req) => {
  const { zona: _z, pagina: _p, ...f } = filtrosDeQuery(req.nextUrl.searchParams);
  return NextResponse.json(await mapa(f), { headers: { 'Cache-Control': 'public, max-age=60' } });
});
