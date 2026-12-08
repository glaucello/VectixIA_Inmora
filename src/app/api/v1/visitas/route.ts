import { NextResponse } from 'next/server';
import { NuevaVisita } from '@/server/esquemas/agenda';
import { consulta, contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { agenda, agendar } from '@/server/servicios/visitas';

// Agenda de la semana (?desde=AAAA-MM-DD&agente=ID) y alta de una visita.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'visitas.gestionar');
  const q = consulta(req);
  const agente = Number(q.agente);
  return NextResponse.json(await agenda(u, { desde: q.desde ?? null, agenteId: Number.isInteger(agente) && agente > 0 ? agente : null }));
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'visitas.gestionar');
  return NextResponse.json(await agendar(u, await leerJson(req, NuevaVisita), contexto(req).ip), { status: 201 });
});
