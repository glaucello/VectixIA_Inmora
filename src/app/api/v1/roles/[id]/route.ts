import { NextResponse } from 'next/server';
import { DatosRol } from '@/server/esquemas/usuarios';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { borrar, editar } from '@/server/servicios/roles';

// Un rol: cambiar nombre y permisos, o borrarlo (solo los propios y sin personas asignadas).
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  const id = await idDe(ctx);
  await editar(u, id, await leerJson(req, DatosRol), contexto(req).ip);
  return NextResponse.json({ ok: true });
});

export const DELETE = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  await borrar(u, await idDe(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
