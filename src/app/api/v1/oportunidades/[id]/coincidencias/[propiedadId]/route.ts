import { NextResponse } from 'next/server';
import { z } from 'zod';
import { contexto, leerJson, numeroDeUrl, requerirSesionApi, ruta } from '@/server/http';
import { descartar } from '@/server/servicios/matching';

type Ctx = { params: Promise<{ id: string; propiedadId: string }> };

const Cambio = z.object({ descartada: z.boolean() }).strict();

// Una propiedad sugerida por el matching: descartarla (deja de mostrarse y de avisarse) o volver a mostrarla.
export const PATCH = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'oportunidades.editar');
  const p = await ctx.params;
  const { descartada } = await leerJson(req, Cambio);
  await descartar(u, numeroDeUrl(p.id), numeroDeUrl(p.propiedadId), descartada, contexto(req).ip);
  return NextResponse.json({ ok: true });
});
