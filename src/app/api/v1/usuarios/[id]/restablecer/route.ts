import { NextResponse } from 'next/server';
import { contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { restablecerAcceso } from '@/server/servicios/usuarios';

// Restablecer el acceso: contraseña temporal nueva (se muestra una vez) y segundo factor de cero.
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  return NextResponse.json(await restablecerAcceso(u, await idDe(ctx), contexto(req).ip));
});
