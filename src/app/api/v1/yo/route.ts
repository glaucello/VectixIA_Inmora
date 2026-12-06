import { NextResponse } from 'next/server';
import { requerirSesionApi, ruta } from '@/server/http';
import { PERMISOS, tienePermiso } from '@/server/servicios/permisos';

export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req);
  const permisos = PERMISOS.filter((p) => tienePermiso(u, p)).map((p) => ({ permiso: p, alcance: u.permisos[p] }));
  return NextResponse.json({ usuario: { id: u.id, email: u.email, nombre: u.nombre, roles: u.roles }, permisos });
});
