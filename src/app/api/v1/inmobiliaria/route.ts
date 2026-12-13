import { NextResponse } from 'next/server';
import { DatosInmobiliaria } from '@/server/esquemas/inmobiliaria';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { guardar } from '@/server/servicios/inmobiliaria';

// Contacto y datos legales de la inmobiliaria (portal, ficha y documentos).
export const PUT = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'configuracion.editar');
  return NextResponse.json({ datos: await guardar(u, await leerJson(req, DatosInmobiliaria), contexto(req).ip) });
});
