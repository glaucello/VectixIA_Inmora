import { NextResponse } from 'next/server';
import { NuevaSeleccion } from '@/server/esquemas/agenda';
import { consulta, contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { candidatas, enviar } from '@/server/servicios/enviadas';

// Propiedades para mandar (sugeridas por lo que busca, o ?q= por código, título o zona) y envío de la selección.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  return NextResponse.json({ propiedades: await candidatas(u, await idDe(ctx), (consulta(req).q ?? '').slice(0, 80)) });
});

export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  return NextResponse.json(await enviar(u, await idDe(ctx), await leerJson(req, NuevaSeleccion), contexto(req).ip), { status: 201 });
});
