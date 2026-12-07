import { NextResponse } from 'next/server';
import { contexto, leerJson, ruta } from '@/server/http';
import { Registro } from '@/server/esquemas/portal';
import { registrar } from '@/server/servicios/portal';

// Respuesta idéntica exista o no una cuenta con ese correo (no revela quién está registrado).
export const POST = ruta(async (req) => {
  const d = await leerJson(req, Registro);
  await registrar({ ...d, apellido: d.apellido ?? null }, contexto(req));
  return NextResponse.json({ ok: true }, { status: 202 });
});
