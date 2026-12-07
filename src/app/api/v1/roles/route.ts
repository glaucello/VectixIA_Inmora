import { NextResponse } from 'next/server';
import { DatosRol } from '@/server/esquemas/usuarios';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { catalogo, crear, listar } from '@/server/servicios/roles';

// Roles con sus permisos y el catálogo de permisos; alta de un rol propio.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  const [roles, permisos] = await Promise.all([listar(u), catalogo(u)]);
  return NextResponse.json({ roles, permisos });
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  return NextResponse.json({ id: await crear(u, await leerJson(req, DatosRol), contexto(req).ip) }, { status: 201 });
});
