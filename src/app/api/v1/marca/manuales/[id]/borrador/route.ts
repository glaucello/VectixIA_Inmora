import { NextResponse } from 'next/server';
import { Borrador } from '@/server/esquemas/marca';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { descartarBorrador, guardarBorrador } from '@/server/servicios/marca';

// Borrador del manual: guardar los cambios (devuelve la revisión de contraste) o descartarlos.
export const PUT = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  const id = await idDe(ctx);
  const revision = await guardarBorrador(u, id, await leerJson(req, Borrador), contexto(req).ip);
  return NextResponse.json({ revision });
});

export const DELETE = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  await descartarBorrador(u, await idDe(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
