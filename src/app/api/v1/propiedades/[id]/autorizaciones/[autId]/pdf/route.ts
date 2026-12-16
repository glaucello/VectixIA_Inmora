import { NextResponse } from 'next/server';
import { MAX_PDF_AUTORIZACION } from '@/dominio/autorizaciones';
import { contexto, numeroDeUrl, requerirSesionApi, respuestaPdf, ruta } from '@/server/http';
import { leerPdf, subirPdf } from '@/server/servicios/autorizaciones';
import { ErrorApp } from '@/server/servicios/errores';

type Ctx = { params: Promise<{ id: string; autId: string }> };
const ids = async (ctx: Ctx) => {
  const p = await ctx.params;
  return [numeroDeUrl(p.id), numeroDeUrl(p.autId)] as const;
};
const muyGrande = () => new ErrorApp(413, 'pdf_grande', 'El PDF supera los 10 MB. Escanealo con menos resolución.');

// PDF de la autorización firmada: documentación privada (propiedades.documentos, lo verifica el servicio).
export const GET = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.documentos');
  const [id, autId] = await ids(ctx);
  return respuestaPdf(await leerPdf(u, id, autId));
});

// POST (multipart): campo "archivo" con el PDF. Reemplaza al anterior si había.
export const POST = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const [id, autId] = await ids(ctx);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PDF_AUTORIZACION + 64 * 1024) throw muyGrande();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ErrorApp(400, 'formulario_invalido', 'No se pudo leer el archivo enviado.');
  }
  const archivo = form.get('archivo');
  if (!(archivo instanceof File)) throw new ErrorApp(400, 'sin_archivo', 'Elegí el PDF de la autorización.');
  if (archivo.size > MAX_PDF_AUTORIZACION) throw muyGrande();
  await subirPdf(u, id, autId, Buffer.from(await archivo.arrayBuffer()), contexto(req).ip);
  return NextResponse.json({ ok: true }, { status: 201 });
});
