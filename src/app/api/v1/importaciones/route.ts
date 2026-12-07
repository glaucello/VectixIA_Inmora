import { NextResponse } from 'next/server';
import { contexto, requerirSesionApi, ruta } from '@/server/http';
import { MAX_BYTES } from '@/server/importacion/archivo';
import { ErrorApp } from '@/server/servicios/errores';
import { listar, validarArchivo } from '@/server/servicios/importaciones';

const muyGrande = () => new ErrorApp(413, 'archivo_grande', 'El archivo supera los 10 MB. Dividilo en partes.');

// Importación de cartera. GET: historial. POST (multipart, campo "archivo"): lee y valida la
// planilla y devuelve la vista previa; nada se crea hasta confirmar.
export const GET = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'propiedades.importar');
  return NextResponse.json(await listar(u));
});

export const POST = ruta(async (req) => {
  const u = await requerirSesionApi(req, 'propiedades.importar');
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES + 64 * 1024) throw muyGrande();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ErrorApp(400, 'formulario_invalido', 'No se pudo leer el archivo enviado.');
  }
  const archivo = form.get('archivo');
  if (!(archivo instanceof File)) throw new ErrorApp(400, 'sin_archivo', 'Elegí la planilla (.xlsx o .csv).');
  if (archivo.size > MAX_BYTES) throw muyGrande();
  const r = await validarArchivo(u, { nombre: archivo.name, datos: Buffer.from(await archivo.arrayBuffer()) }, contexto(req).ip);
  return NextResponse.json(r, { status: 201 });
});
