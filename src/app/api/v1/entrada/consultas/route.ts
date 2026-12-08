// API de entrada: n8n, Zernio u otra integración cargan consultas (WhatsApp, Instagram, formularios
// externos, portales). Authorization: Bearer inm_… con el permiso consultas.crear.
import { NextResponse } from 'next/server';
import { ClaveIdempotencia, ConsultaEntrante } from '@/server/esquemas/crm';
import { leerJson, rutaEntrada } from '@/server/http';
import { autenticar, recibirConsulta } from '@/server/servicios/entrada';

export const POST = rutaEntrada(async (req) => {
  const integ = await autenticar(req.headers.get('authorization'), 'consultas.crear');
  const clave = req.headers.get('idempotency-key');
  const datos = await leerJson(req, ConsultaEntrante);
  const r = await recibirConsulta(integ, datos, clave === null ? null : ClaveIdempotencia.parse(clave));
  return NextResponse.json(r.cuerpo, { status: r.estado });
});
