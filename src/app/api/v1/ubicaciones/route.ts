import { NextResponse } from 'next/server';
import { UbicacionNueva } from '@/server/esquemas/maestros';
import { consulta, contexto, leerJson, requerirSesionApi, ruta } from '@/server/http';
import { tienePermiso } from '@/server/servicios/permisos';
import { buscar, camino, crear, hijos } from '@/server/servicios/ubicaciones';

const id = (v: string | undefined) => (v && /^\d{1,10}$/.test(v) ? Number(v) : null);

// ?q=texto  autocompletar (solo activas; con todas=1 y permiso de maestros, también las inactivas)
// ?padre=ID hijos directos (sin padre: provincias), con el camino hasta ese padre
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req);
  const q = consulta(req);
  if (q.q !== undefined) {
    const todas = q.todas === '1' && tienePermiso(u, 'maestros.editar');
    return NextResponse.json({ ubicaciones: await buscar(q.q, { soloActivas: !todas }) });
  }
  const padre = id(q.padre);
  const [lista, migas] = await Promise.all([hijos(padre), padre ? camino(padre) : Promise.resolve([])]);
  return NextResponse.json({ ubicaciones: lista, camino: migas });
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'maestros.editar');
  return NextResponse.json({ id: await crear(u, await leerJson(req, UbicacionNueva), contexto(req).ip) }, { status: 201 });
});
