import { NextResponse } from 'next/server';
import { PedidoRecuperacion } from '@/server/esquemas/cuenta';
import { contexto, leerJson, ruta } from '@/server/http';
import { pedirRecuperacion } from '@/server/servicios/recuperar-clave';

// "Olvidé mi contraseña" del panel: responde siempre lo mismo, exista o no el correo.
export const POST = ruta(async (req) => {
  const { email } = await leerJson(req, PedidoRecuperacion);
  await pedirRecuperacion(email, contexto(req));
  return NextResponse.json({ ok: true }, { status: 202 });
});
