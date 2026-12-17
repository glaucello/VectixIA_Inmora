import { NextResponse } from 'next/server';
import { MAX_DOCUMENTO } from '@/dominio/propietarios';
import { TipoDoc } from '@/server/esquemas/documentos';
import { contexto, leerArchivo, ruta } from '@/server/http';
import { exigirCuentaPortal } from '@/server/portal-http';
import { idDeMiPropiedad, subirDocumento } from '@/server/servicios/propietarios';

type Ctx = { params: Promise<{ codigo: string }> };

// Documento privado que el dueño comparte con su agente (multipart: "archivo" y "tipo").
export const POST = ruta<Ctx>(async (req, ctx) => {
  const cuenta = await exigirCuentaPortal(req);
  const id = await idDeMiPropiedad(cuenta, (await ctx.params).codigo);
  const { archivo, campos } = await leerArchivo(req, MAX_DOCUMENTO, 'El archivo supera los 15 MB. Escanealo con menos resolución.');
  const tipo = TipoDoc.parse(campos.get('tipo'));
  const doc = await subirDocumento({ cuenta }, id, { tipo, nombre: archivo.name, datos: Buffer.from(await archivo.arrayBuffer()) }, contexto(req).ip);
  return NextResponse.json({ documento: doc }, { status: 201 });
});
