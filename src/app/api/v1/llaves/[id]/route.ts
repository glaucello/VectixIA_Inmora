import { NextResponse } from 'next/server';
import { DatosLlave } from '@/server/esquemas/medios';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { borrar, editar } from '@/server/servicios/llaves';

// Un llavero: corregir número o descripción, o borrarlo si se cargó por error (sin movimientos).
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'llaves.gestionar');
  await editar(u, await idDe(ctx), await leerJson(req, DatosLlave), contexto(req).ip);
  return NextResponse.json({ ok: true });
});

export const DELETE = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'llaves.gestionar');
  await borrar(u, await idDe(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
