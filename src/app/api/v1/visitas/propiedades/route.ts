import { NextResponse } from 'next/server';
import { consulta, requerirSesionApi, ruta } from '@/server/http';
import { propiedadesParaVisita } from '@/server/servicios/visitas';

// Buscador de propiedades al agendar una visita (?q= código, título, calle o zona).
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'visitas.gestionar');
  return NextResponse.json({ opciones: await propiedadesParaVisita(u, (consulta(req).q ?? '').slice(0, 80)) });
});
