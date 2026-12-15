import { NextResponse } from 'next/server';
import { SmtpEntrada } from '@/server/esquemas/correo';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { configurarSmtp, obtenerSmtp } from '@/server/servicios/correo-saliente';

// La contraseña SMTP nunca sale del servidor: solo se informa si hay una guardada.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'integraciones.gestionar');
  return NextResponse.json({ smtp: await obtenerSmtp(u) });
});

export const PUT = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'integraciones.gestionar');
  return NextResponse.json({ smtp: await configurarSmtp(u, await leerJson(req, SmtpEntrada), contexto(req).ip) });
});
