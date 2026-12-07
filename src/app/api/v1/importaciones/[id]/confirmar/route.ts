import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, idDe, leerJson, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { confirmar } from '@/server/servicios/importaciones';

const Confirmacion = z.strictObject({ incluirAdvertencias: z.boolean().default(false) });

// Crea las propiedades de las filas válidas (cada una en su transacción).
export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.importar');
  return NextResponse.json(await confirmar(u, await idDe(ctx), await leerJson(req, Confirmacion), contexto(req).ip));
});
