import { NextResponse } from 'next/server';
import { contexto, requerirSesionApi, ruta } from '@/server/http';
import { probarSmtp } from '@/server/servicios/correo-saliente';

// Se conecta y se autentica contra el servidor SMTP, sin mandar nada.
export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'integraciones.gestionar');
  return NextResponse.json(await probarSmtp(u, contexto(req).ip));
});
