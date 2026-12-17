import { NextResponse } from 'next/server';
import { contexto, numeroDeUrl, requerirSesionApi, ruta } from '@/server/http';
import { invitarTitular } from '@/server/servicios/propietarios';

type Ctx = { params: Promise<{ id: string; personaId: string }> };

// Da acceso al portal de propietarios a un titular: invitación para elegir contraseña o aviso si ya tiene cuenta.
export const POST = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const p = await ctx.params;
  const resultado = await invitarTitular(u, numeroDeUrl(p.id), numeroDeUrl(p.personaId), contexto(req).ip);
  return NextResponse.json({ resultado });
});
