import { NextResponse } from 'next/server';
import { ConsultaPortal } from '@/server/esquemas/crm';
import { contexto, leerJson, ruta } from '@/server/http';
import { COOKIE_PORTAL } from '@/server/seguridad/cookies';
import { recibir } from '@/server/servicios/consultas-portal';

// Formularios del portal (consultar, pedir visita, tasá tu propiedad). Respuesta igual siempre.
export const POST = ruta(async (req) => {
  const { aceptaPolitica: _a, ...d } = await leerJson(req, ConsultaPortal);
  await recibir(d, contexto(req), req.cookies.get(COOKIE_PORTAL)?.value);
  return NextResponse.json({ ok: true }, { status: 202 });
});
