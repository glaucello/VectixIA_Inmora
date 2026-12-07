import { NextResponse } from 'next/server';
import { DatosUsuario } from '@/server/esquemas/usuarios';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { editar } from '@/server/servicios/usuarios';

// Datos, sucursal y roles de un usuario.
export const PATCH = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  const id = await idDe(ctx);
  await editar(u, id, await leerJson(req, DatosUsuario), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
