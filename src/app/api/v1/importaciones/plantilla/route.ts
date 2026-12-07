import { NextResponse } from 'next/server';
import { plantillaCsv } from '@/dominio/importacion';
import { requerirSesionApi, ruta } from '@/server/http';

// Plantilla CSV con el encabezado y una fila de ejemplo.
export const GET = ruta(async (req) => {
  await requerirSesionApi(req, 'propiedades.importar');
  return new NextResponse(plantillaCsv(), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="plantilla-propiedades.csv"',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
