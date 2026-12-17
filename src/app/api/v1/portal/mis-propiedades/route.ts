import { NextResponse } from 'next/server';
import { DatosAltaDueno } from '@/dominio/propietarios';
import { contexto, leerJson, ruta } from '@/server/http';
import { exigirCuentaPortal } from '@/server/portal-http';
import { altaPropia, misPropiedades } from '@/server/servicios/propietarios';

export const GET = ruta(async (req) => NextResponse.json({ propiedades: await misPropiedades(await exigirCuentaPortal(req)) }));

// "Publicá tu propiedad": queda para revisar; nunca se publica sola.
export const POST = ruta(async (req) => {
  const cuenta = await exigirCuentaPortal(req);
  return NextResponse.json(await altaPropia(cuenta, await leerJson(req, DatosAltaDueno), contexto(req)), { status: 201 });
});
