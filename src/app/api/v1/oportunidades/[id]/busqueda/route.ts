import { NextResponse } from 'next/server';
import { BusquedaActiva } from '@/server/esquemas/crm';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { guardarBusqueda } from '@/server/servicios/oportunidades';

// Qué busca la persona (perfil de demanda): base de las propiedades enviadas y del matching.
export const PUT = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  await guardarBusqueda(u, await idDe(ctx), await leerJson(req, BusquedaActiva), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
