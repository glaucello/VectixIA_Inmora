import { NextResponse } from 'next/server';
import { ConfiguracionCrm } from '@/server/esquemas/crm';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { guardar } from '@/server/servicios/asignacion';

// Reglas de asignación, captador primero y SLA de primera respuesta.
export const PUT = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'crm.reglas');
  await guardar(u, await leerJson(req, ConfiguracionCrm), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
