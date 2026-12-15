import { NextResponse } from 'next/server';
import { RecuperacionClave } from '@/server/esquemas/cuenta';
import { contexto, leerJson, ruta } from '@/server/http';
import { confirmarRecuperacion } from '@/server/servicios/recuperar-clave';

// Contraseña nueva con el enlace del correo. No abre sesión: se ingresa después con el segundo factor.
export const POST = ruta(async (req) => {
  const { token, nueva } = await leerJson(req, RecuperacionClave);
  await confirmarRecuperacion(token, nueva, contexto(req));
  return NextResponse.json({ ok: true });
});
