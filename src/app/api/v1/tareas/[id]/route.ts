import { NextResponse } from 'next/server';
import { EstadoTarea } from '@/server/esquemas/crm';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { cambiarEstado } from '@/server/servicios/tareas';

export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.ver');
  await cambiarEstado(u, await idDe(ctx), (await leerJson(req, EstadoTarea)).estado, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
