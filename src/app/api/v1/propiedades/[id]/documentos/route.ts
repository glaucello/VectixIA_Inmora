import { NextResponse } from 'next/server';
import { MAX_DOCUMENTO } from '@/dominio/propietarios';
import { TipoDoc } from '@/server/esquemas/documentos';
import { contexto, idDe, leerArchivo, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { documentosEquipo, subirDocumento } from '@/server/servicios/propietarios';

// Documentación privada de la propiedad (propiedades.documentos para ver; editar para subir).
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.documentos');
  return NextResponse.json(await documentosEquipo(u, await idDe(ctx)));
});

export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.documentos');
  const id = await idDe(ctx);
  const { archivo, campos } = await leerArchivo(req, MAX_DOCUMENTO, 'El archivo supera los 15 MB. Escanealo con menos resolución.');
  const tipo = TipoDoc.parse(campos.get('tipo'));
  const doc = await subirDocumento({ usuario: u }, id, { tipo, nombre: archivo.name, datos: Buffer.from(await archivo.arrayBuffer()) }, contexto(req).ip);
  return NextResponse.json({ documento: doc }, { status: 201 });
});
