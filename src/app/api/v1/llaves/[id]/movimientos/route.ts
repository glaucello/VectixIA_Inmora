import { NextResponse } from 'next/server';
import { MovimientoLlave } from '@/server/esquemas/medios';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { mover } from '@/server/servicios/llaves';

// Retiro, devolución, entrega al propietario o extravío de una llave.
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'llaves.gestionar');
  await mover(u, await idDe(ctx), await leerJson(req, MovimientoLlave), contexto(req).ip);
  return NextResponse.json({ ok: true }, { status: 201 });
});
