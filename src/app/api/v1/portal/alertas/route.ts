import { NextResponse } from 'next/server';
import { z } from 'zod';
import { FRECUENCIAS } from '@/dominio/cuenta-buscador';
import { leerJson, ruta } from '@/server/http';
import { exigirCuentaPortal } from '@/server/portal-http';
import { crearAlerta, misAlertas } from '@/server/servicios/cuenta-buscador';

const Nueva = z.object({ consulta: z.string().max(2000), nombre: z.string().max(80).nullish(), frecuencia: z.enum(FRECUENCIAS) }).strict();

export const GET = ruta(async (req) => NextResponse.json({ alertas: await misAlertas(await exigirCuentaPortal(req)) }));

// Alerta por correo con los filtros de /buscar (el query string tal cual).
export const POST = ruta(async (req) => {
  const cuenta = await exigirCuentaPortal(req);
  return NextResponse.json(await crearAlerta(cuenta, await leerJson(req, Nueva)), { status: 201 });
});
