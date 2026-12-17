import { NextResponse } from 'next/server';
import { ruta } from '@/server/http';
import { COOKIE_PORTAL } from '@/server/seguridad/cookies';
import { idsFavoritos } from '@/server/servicios/cuenta-buscador';
import { cuentaDeSesion } from '@/server/servicios/portal';

// Ids de las propiedades guardadas, para pintar los corazones. Lo pide cada página con tarjetas,
// también la del visitante sin cuenta: en ese caso responde sesion: false (no un error).
export const GET = ruta(async (req) => {
  const cuenta = await cuentaDeSesion(req.cookies.get(COOKIE_PORTAL)?.value);
  return NextResponse.json(cuenta ? { sesion: true, ids: await idsFavoritos(cuenta) } : { sesion: false, ids: [] });
});
