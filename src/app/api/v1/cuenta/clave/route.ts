import { NextResponse } from 'next/server';
import { CambioClave } from '@/server/esquemas/cuenta';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { cambiarClavePropia } from '@/server/servicios/auth';

// "Mi cuenta": cambiar la propia contraseña (cierra las demás sesiones abiertas).
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req);
  const { actual, nueva } = await leerJson(req, CambioClave);
  await cambiarClavePropia(u, actual, nueva, contexto(req));
  return NextResponse.json({ ok: true });
});
