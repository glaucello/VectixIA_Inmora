import { NextResponse } from 'next/server';
import { ruta } from '@/server/http';
import { COOKIE_MFA } from '@/server/seguridad/cookies';
import { iniciarAltaMfa } from '@/server/servicios/auth';

// Genera un secreto TOTP nuevo (pendiente de confirmar) y devuelve el QR para escanearlo.
export const POST = ruta(async (req) => {
  const d = await iniciarAltaMfa(req.cookies.get(COOKIE_MFA)?.value);
  return NextResponse.json({ secreto: d.secreto, qrSvg: d.qrSvg, email: d.email });
});
