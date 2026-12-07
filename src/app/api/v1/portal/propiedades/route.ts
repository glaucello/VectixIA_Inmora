import { NextResponse } from 'next/server';
import { filtrosDeQuery } from '@/dominio/portal-busqueda';
import { ruta } from '@/server/http';
import { buscar } from '@/server/servicios/portal-busqueda';

// Búsqueda pública del portal: solo lo publicado, sin datos privados. Mismos filtros que /buscar.
export const GET = ruta(async (req) => {
  const r = await buscar(filtrosDeQuery(req.nextUrl.searchParams));
  return NextResponse.json(r, { headers: { 'Cache-Control': 'public, max-age=60' } });
});
