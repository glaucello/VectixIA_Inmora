import { NextResponse } from 'next/server';
import { MAX_FOTO_BYTES } from '@/dominio/medios';
import { TextoAlternativo, TipoMedio } from '@/server/esquemas/medios';
import { contexto, idDe, requerirSesionApi, ruta, type ConId } from '@/server/http';
import { ErrorApp } from '@/server/servicios/errores';
import { listar, subir } from '@/server/servicios/medios';

const muyGrande = () => new ErrorApp(413, 'foto_grande', 'La foto supera los 20 MB. Exportala más liviana.');

// Fotos y planos de la propiedad. POST (multipart): campo "archivo" (una imagen por pedido), "tipo"
// (foto o plano) y "textoAlternativo" opcional. Se procesa en el momento y vuelve el medio creado.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.ver');
  return NextResponse.json(await listar(u, await idDe(ctx)));
});

export const POST = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.editar');
  const id = await idDe(ctx);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_FOTO_BYTES + 64 * 1024) throw muyGrande();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ErrorApp(400, 'formulario_invalido', 'No se pudo leer el archivo enviado.');
  }
  const archivo = form.get('archivo');
  if (!(archivo instanceof File)) throw new ErrorApp(400, 'sin_archivo', 'Elegí una imagen.');
  if (archivo.size > MAX_FOTO_BYTES) throw muyGrande();
  const tipo = TipoMedio.parse(form.get('tipo') ?? 'foto');
  const texto = TextoAlternativo.parse(form.get('textoAlternativo') ?? null);
  const m = await subir(u, id, { datos: Buffer.from(await archivo.arrayBuffer()), tipo, textoAlternativo: texto }, contexto(req).ip);
  return NextResponse.json(m, { status: 201 });
});
