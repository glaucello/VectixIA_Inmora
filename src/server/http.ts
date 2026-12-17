import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import type { Contexto, TokensSesion } from './servicios/auth';
import { ErrorApp, noAutenticado, prohibido } from './servicios/errores';
import { tienePermiso, type Permiso } from './servicios/permisos';
import { sesionDesdeToken, type Usuario } from './servicios/sesion';
import {
  COOKIE_ACCESO,
  COOKIE_MFA,
  COOKIE_REFRESH,
  opcionesAcceso,
  opcionesBorrar,
  opcionesRefresh,
} from './seguridad/cookies';

export function contexto(req: NextRequest): Contexto {
  const reenviada = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return {
    ip: (reenviada || req.headers.get('x-real-ip') || null)?.slice(0, 45) ?? null,
    agente: req.headers.get('user-agent'),
  };
}

function origenesPermitidos(req: NextRequest): Set<string> {
  const s = new Set<string>();
  if (process.env.APP_URL) s.add(new URL(process.env.APP_URL).origin);
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (host) {
    const proto = req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol.replace(':', '');
    s.add(`${proto}://${host}`);
  }
  return s;
}

/**
 * Protección CSRF (PLAN.md 4.6): además de SameSite=Strict, todo pedido que modifica datos
 * debe venir de nuestro propio origen. Se aplica en el Route Handler, no en el proxy.
 */
export function verificarOrigen(req: NextRequest): void {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  const origen = req.headers.get('origin');
  if (origen) {
    if (!origenesPermitidos(req).has(origen)) throw new ErrorApp(403, 'origen', 'Pedido rechazado: origen no permitido.');
    return;
  }
  // Sin Origin: solo se acepta si el navegador declara que es del mismo sitio.
  if (req.headers.get('sec-fetch-site') !== 'same-origin') {
    throw new ErrorApp(403, 'origen', 'Pedido rechazado: origen no permitido.');
  }
}

export async function leerJson<T>(req: NextRequest, esquema: ZodType<T>): Promise<T> {
  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    throw new ErrorApp(400, 'json_invalido', 'El cuerpo del pedido no es JSON válido.');
  }
  return esquema.parse(cuerpo);
}

/** Contexto de las rutas con [id] (Next.js 16: params es una promesa). */
export type ConId = { params: Promise<{ id: string }> };

/** Id numérico de la URL; cualquier otra cosa responde 404. */
export async function idDe(ctx: ConId): Promise<number> {
  return numeroDeUrl((await ctx.params).id);
}

/** Número de un segmento de la URL (otros parámetros además de [id]); cualquier otra cosa responde 404. */
export function numeroDeUrl(id: string): number {
  const n = Number(id);
  if (!/^\d{1,15}$/.test(id) || !Number.isSafeInteger(n) || n <= 0) {
    throw new ErrorApp(404, 'no_encontrado', 'No encontramos lo que buscás.');
  }
  return n;
}

/** Filtros del query string, validados. */
export function consulta(req: NextRequest): Record<string, string> {
  return Object.fromEntries(req.nextUrl.searchParams.entries());
}

export function respuestaError(e: unknown): NextResponse {
  if (e instanceof ErrorApp) {
    return NextResponse.json({ error: { codigo: e.codigo, mensaje: e.message } }, { status: e.estado });
  }
  if (e instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          codigo: 'validacion',
          mensaje: 'Revisá los datos ingresados.',
          campos: e.issues.flatMap((i) =>
            // Un campo de más (esquemas .strict()) se informa con su nombre, uno por clave.
            i.code === 'unrecognized_keys'
              ? i.keys.map((k) => ({ campo: [...i.path, k].join('.'), mensaje: 'Campo no permitido.' }))
              : [{ campo: i.path.join('.'), mensaje: i.message }],
          ),
        },
      },
      { status: 400 },
    );
  }
  console.error('[api] error inesperado', e);
  return NextResponse.json({ error: { codigo: 'interno', mensaje: 'Ocurrió un error inesperado. Probá de nuevo.' } }, { status: 500 });
}

type Manejador<C> = (req: NextRequest, ctx: C) => Promise<NextResponse>;

/** Envuelve un Route Handler: valida el origen y traduce errores a JSON con su código HTTP. */
export function ruta<C = unknown>(fn: Manejador<C>): Manejador<C> {
  return async (req, ctx) => {
    try {
      verificarOrigen(req);
      const r = await fn(req, ctx);
      // Sin caché por defecto; un handler puede fijar la suya a propósito (imágenes que no cambian).
      if (!r.headers.has('Cache-Control')) r.headers.set('Cache-Control', 'no-store');
      return r;
    } catch (e) {
      const r = respuestaError(e);
      r.headers.set('Cache-Control', 'no-store');
      return r;
    }
  };
}

/**
 * Envuelve un Route Handler de la API de entrada (/api/v1/entrada, PLAN-V2 2.2): se autentica con
 * un token Bearer, no con cookies, así que no lleva la verificación de origen (CSRF) y nunca
 * acepta la sesión de la pantalla. Errores en JSON con su código HTTP; el 429 suma Retry-After.
 */
export function rutaEntrada(fn: (req: NextRequest) => Promise<NextResponse>): (req: NextRequest) => Promise<NextResponse> {
  return async (req) => {
    let r: NextResponse;
    try {
      r = await fn(req);
    } catch (e) {
      r = respuestaError(e);
      if (e instanceof ErrorApp && e.estado === 429) r.headers.set('Retry-After', '60');
      if (e instanceof ErrorApp && e.estado === 401) r.headers.set('WWW-Authenticate', 'Bearer');
    }
    r.headers.set('Cache-Control', 'no-store');
    return r;
  };
}

/** Exige sesión válida (y un permiso, si se indica) en un Route Handler. 401 sin sesión, 403 sin permiso. */
export async function requerirSesionApi(req: NextRequest, permiso?: Permiso): Promise<Usuario> {
  const u = await sesionDesdeToken(req.cookies.get(COOKIE_ACCESO)?.value);
  if (!u) throw noAutenticado();
  if (permiso && !tienePermiso(u, permiso)) throw prohibido();
  return u;
}

export function fijarCookiesSesion(res: NextResponse, t: TokensSesion): void {
  res.cookies.set(COOKIE_ACCESO, t.acceso, opcionesAcceso());
  res.cookies.set(COOKIE_REFRESH, t.refresh, opcionesRefresh());
  res.cookies.set(COOKIE_MFA, '', opcionesBorrar('/'));
}

export function borrarCookiesSesion(res: NextResponse): void {
  res.cookies.set(COOKIE_ACCESO, '', opcionesBorrar('/'));
  res.cookies.set(COOKIE_REFRESH, '', opcionesBorrar('/api/v1/auth'));
  res.cookies.set(COOKIE_MFA, '', opcionesBorrar('/'));
}

/** PDF que se abre en el navegador (y se guarda con ese nombre). No se indexa ni queda en cachés compartidas. */
export function respuestaPdf(r: { contenido: Buffer; nombre: string }): NextResponse {
  return new NextResponse(new Uint8Array(r.contenido), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${r.nombre}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}

/** Documento privado (PDF o imagen ya verificados por su contenido), con su nombre original. */
export function respuestaArchivo(r: { contenido: Buffer; nombre: string; mime: string }): NextResponse {
  const ascii = r.nombre.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return new NextResponse(new Uint8Array(r.contenido), {
    headers: {
      'Content-Type': r.mime,
      'Content-Disposition': `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(r.nombre)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}

/** Un archivo de un formulario multipart (campo "archivo") más los demás campos de texto. */
export async function leerArchivo(req: NextRequest, maximo: number, mensajeGrande: string): Promise<{ archivo: File; campos: FormData }> {
  const grande = () => new ErrorApp(413, 'archivo_grande', mensajeGrande);
  if (Number(req.headers.get('content-length') ?? 0) > maximo + 64 * 1024) throw grande();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ErrorApp(400, 'formulario_invalido', 'No se pudo leer el archivo enviado.');
  }
  const archivo = form.get('archivo');
  if (!(archivo instanceof File) || archivo.size === 0) throw new ErrorApp(400, 'sin_archivo', 'Elegí el archivo que querés subir.');
  if (archivo.size > maximo) throw grande();
  return { archivo, campos: form };
}
