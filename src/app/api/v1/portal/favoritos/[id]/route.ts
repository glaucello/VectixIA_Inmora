import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, idDe, leerJson, ruta, type ConId } from '@/server/http';
import { exigirCuentaPortal } from '@/server/portal-http';
import { guardarFavorito, quitarFavorito } from '@/server/servicios/cuenta-buscador';

const Cuerpo = z.object({ nota: z.string().max(500).nullish() }).strict();

// Guardar una propiedad (y su nota privada) o quitarla de los favoritos de la cuenta.
export const PUT = ruta<ConId>(async (req, ctx) => {
  const cuenta = await exigirCuentaPortal(req);
  const d = await leerJson(req, Cuerpo);
  await guardarFavorito(cuenta, await idDe(ctx), d.nota, contexto(req));
  return new NextResponse(null, { status: 204 });
});

export const DELETE = ruta<ConId>(async (req, ctx) => {
  await quitarFavorito(await exigirCuentaPortal(req), await idDe(ctx));
  return new NextResponse(null, { status: 204 });
});
