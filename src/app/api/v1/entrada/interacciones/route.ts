// API de entrada: mensajes que siguen a un primer contacto (van a la ficha 360 de la persona).
// Authorization: Bearer inm_… con el permiso interacciones.crear.
import { NextResponse } from 'next/server';
import { ClaveIdempotencia, InteraccionEntrante } from '@/server/esquemas/crm';
import { leerJson, rutaEntrada } from '@/server/http';
import { autenticar, recibirInteraccion } from '@/server/servicios/entrada';

export const POST = rutaEntrada(async (req) => {
  const integ = await autenticar(req.headers.get('authorization'), 'interacciones.crear');
  const clave = req.headers.get('idempotency-key');
  const datos = await leerJson(req, InteraccionEntrante);
  const r = await recibirInteraccion(integ, datos, clave === null ? null : ClaveIdempotencia.parse(clave));
  return NextResponse.json(r.cuerpo, { status: r.estado });
});
