import { NextResponse } from 'next/server';
import { LOGO_MAXIMO_BYTES } from '@/dominio/marca';
import { VarianteLogoEsquema } from '@/server/esquemas/marca';
import { contexto, idDe, requerirSesionApi, ruta } from '@/server/http';
import { ErrorApp } from '@/server/servicios/errores';
import { logoDelManual, quitarLogo, subirLogo } from '@/server/servicios/marca';

type Ctx = { params: Promise<{ id: string; variante: string }> };
const variante = async (ctx: Ctx) => VarianteLogoEsquema.parse((await ctx.params).variante);
const muyGrande = () => new ErrorApp(413, 'logo_grande', 'El logo supera los 2 MB. Exportalo más liviano.');

// Logo de un manual (principal, negativo o isotipo). GET lo muestra en el editor; POST (multipart,
// campo "archivo") lo reemplaza en el borrador; DELETE vuelve al de VectixIA. Se publica con el manual.
export const GET = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  const r = await logoDelManual(u, await idDe(ctx), await variante(ctx));
  return new NextResponse(new Uint8Array(r.contenido), { headers: { 'Content-Type': r.mime, 'X-Content-Type-Options': 'nosniff' } });
});

export const POST = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  const id = await idDe(ctx);
  const v = await variante(ctx);
  if (Number(req.headers.get('content-length') ?? 0) > LOGO_MAXIMO_BYTES + 64 * 1024) throw muyGrande();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ErrorApp(400, 'formulario_invalido', 'No se pudo leer el archivo enviado.');
  }
  const archivo = form.get('archivo');
  if (!(archivo instanceof File)) throw new ErrorApp(400, 'sin_archivo', 'Elegí la imagen del logo.');
  if (archivo.size > LOGO_MAXIMO_BYTES) throw muyGrande();
  await subirLogo(u, id, v, Buffer.from(await archivo.arrayBuffer()), contexto(req).ip);
  return NextResponse.json({ ok: true }, { status: 201 });
});

export const DELETE = ruta<Ctx>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'marca.editar');
  await quitarLogo(u, await idDe(ctx), await variante(ctx), contexto(req).ip);
  return NextResponse.json({ ok: true });
});
