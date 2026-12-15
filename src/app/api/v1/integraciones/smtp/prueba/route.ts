import { NextResponse } from 'next/server';
import { PruebaCorreo } from '@/server/esquemas/correo';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { enviarPruebaSmtp } from '@/server/servicios/correo-saliente';

// Manda un correo de prueba a la dirección elegida.
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'integraciones.gestionar');
  const { para } = await leerJson(req, PruebaCorreo);
  return NextResponse.json(await enviarPruebaSmtp(u, para, contexto(req).ip));
});
