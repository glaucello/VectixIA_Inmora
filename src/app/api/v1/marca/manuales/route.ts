import { NextResponse } from 'next/server';
import { ManualNuevo } from '@/server/esquemas/marca';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { crearManual, listarManuales } from '@/server/servicios/marca';

// Identidad de marca: lista de manuales y alta de uno nuevo.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  return NextResponse.json({ manuales: await listarManuales(u) });
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  const id = await crearManual(u, await leerJson(req, ManualNuevo), contexto(req).ip);
  return NextResponse.json({ id }, { status: 201 });
});
