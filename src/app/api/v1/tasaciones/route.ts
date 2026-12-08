import { NextResponse, type NextRequest } from 'next/server';
import { consulta, requerirSesionApi, ruta } from '@/server/http';
import { listado } from '@/server/servicios/tasaciones';

const ESTADOS = ['abiertas', 'informadas', 'canceladas', 'todas'] as const;

// Tasaciones del alcance de quien pide (abiertas por defecto).
export const GET = ruta(async (req: NextRequest) => {
  const u = await requerirSesionApi(req, 'tasaciones.gestionar');
  const e = consulta(req).estado;
  return NextResponse.json({ tasaciones: await listado(u, (ESTADOS as readonly string[]).includes(e ?? '') ? (e as (typeof ESTADOS)[number]) : 'abiertas') });
});
