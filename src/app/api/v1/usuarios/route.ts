import { NextResponse } from 'next/server';
import { DatosUsuario } from '@/server/esquemas/usuarios';
import { contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { invitar, listar } from '@/server/servicios/usuarios';

// Equipo de la inmobiliaria: lista e "Invitar usuario" (devuelve la contraseña temporal una sola vez).
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  return NextResponse.json({ usuarios: await listar(u) });
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'usuarios.gestionar');
  return NextResponse.json(await invitar(u, await leerJson(req, DatosUsuario), contexto(req).ip), { status: 201 });
});
