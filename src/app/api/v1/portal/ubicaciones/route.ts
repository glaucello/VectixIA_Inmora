import { NextResponse } from 'next/server';
import { ruta } from '@/server/http';
import { ubicaciones } from '@/server/servicios/portal-busqueda';

// Autocompletar del buscador público: ubicaciones con propiedades publicadas (y cuántas hay).
export const GET = ruta(async (req) => {
  const q = req.nextUrl.searchParams.get('q') ?? '';
  const todas = req.nextUrl.searchParams.get('todas') === '1';
  return NextResponse.json({ ubicaciones: await ubicaciones(q, todas) }, { headers: { 'Cache-Control': 'public, max-age=300' } });
});
