import { NextResponse } from 'next/server';
import { z } from 'zod';
import { FRECUENCIAS } from '@/dominio/cuenta-buscador';
import { idDe, leerJson, ruta, type ConId } from '@/server/http';
import { exigirCuentaPortal } from '@/server/portal-http';
import { borrarAlerta, cambiarAlerta } from '@/server/servicios/cuenta-buscador';

const Cambio = z.object({ nombre: z.string().max(80).optional(), frecuencia: z.enum(FRECUENCIAS).optional(), activa: z.boolean().optional() }).strict();

export const PATCH = ruta<ConId>(async (req, ctx) => {
  const cuenta = await exigirCuentaPortal(req);
  await cambiarAlerta(cuenta, await idDe(ctx), await leerJson(req, Cambio));
  return new NextResponse(null, { status: 204 });
});

export const DELETE = ruta<ConId>(async (req, ctx) => {
  await borrarAlerta(await exigirCuentaPortal(req), await idDe(ctx));
  return new NextResponse(null, { status: 204 });
});
