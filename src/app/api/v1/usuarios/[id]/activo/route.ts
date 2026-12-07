import { NextResponse } from 'next/server';
import { Activo } from '@/server/esquemas/usuarios';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { cambiarActivo } from '@/server/servicios/usuarios';

// Desactivar (corta el acceso y cierra sus sesiones) o reactivar un usuario.
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  const id = await idDe(ctx);
  await cambiarActivo(u, id, (await leerJson(req, Activo)).activo, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
