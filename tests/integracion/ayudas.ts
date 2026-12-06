import { NextRequest, type NextResponse } from 'next/server';
import * as login from '@/app/api/v1/auth/login/route';
import * as alta from '@/app/api/v1/auth/mfa/alta/route';
import * as confirmar from '@/app/api/v1/auth/mfa/alta/confirmar/route';
import { pool } from '@/server/db';
import { crearUsuario } from '@/server/servicios/auth';
import { base32Decodificar, codigoParaPaso, pasoActual } from '@/server/seguridad/totp';

export const ORIGEN = 'http://localhost:3000';

type Handler = (req: NextRequest, ctx: never) => Promise<Response>;

export interface OpcionesPedido {
  metodo?: string;
  cuerpo?: unknown;
  formulario?: FormData;
  cabeceras?: Record<string, string>;
  /** Parámetros de la ruta dinámica, p. ej. { id: '5' } para /propiedades/[id]. */
  params?: Record<string, string>;
}

/** Frasco de cookies mínimo: guarda lo que devuelve cada respuesta, como haría el navegador. */
export class Navegador {
  cookies = new Map<string, string>();

  guardar(res: Response) {
    for (const c of (res as NextResponse).cookies.getAll()) {
      if (c.value === '' || c.maxAge === 0) this.cookies.delete(c.name);
      else this.cookies.set(c.name, c.value);
    }
  }

  async pedir(handler: Handler, ruta: string, opciones: OpcionesPedido = {}) {
    const metodo = opciones.metodo ?? 'POST';
    const cabeceras: Record<string, string> = {
      ...(opciones.formulario ? {} : { 'content-type': 'application/json' }),
      'user-agent': 'vitest',
      host: 'localhost:3000',
      ...(metodo !== 'GET' ? { origin: ORIGEN } : {}),
      ...opciones.cabeceras,
    };
    if (this.cookies.size) cabeceras.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const req = new NextRequest(new URL(ruta, ORIGEN), {
      method: metodo,
      headers: cabeceras,
      body: opciones.formulario ?? (opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo)),
    });
    const res = await handler(req, { params: Promise.resolve(opciones.params ?? {}) } as never);
    this.guardar(res);
    const datos = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
    return { estado: res.status, datos, res };
  }
}

let n = 0;
/** Usuario nuevo con un rol del sistema (claves de la tabla roles: admin, gerencia, agente, tasador, administracion, soporte). */
export async function usuarioNuevo(rol = 'admin') {
  n++;
  const email = `prueba${Date.now()}_${n}@ejemplo.com`;
  const clave = 'clave-de-prueba-larga';
  const id = await crearUsuario({ email, nombre: `Persona Prueba ${n}`, roles: [rol], clave });
  return { id, email, clave };
}

/** Código TOTP para un paso dado (por defecto, el actual). */
export function codigoTotp(secreto: string, desplazamiento = 0): string {
  return codigoParaPaso(base32Decodificar(secreto), pasoActual() + desplazamiento);
}

/** Usuario nuevo del rol pedido, con MFA configurado y una sesión abierta en su Navegador. */
export async function sesionCon(rol = 'admin') {
  const u = await usuarioNuevo(rol);
  const nav = new Navegador();
  await nav.pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email: u.email, clave: u.clave } });
  const a = await nav.pedir(alta.POST, '/api/v1/auth/mfa/alta');
  const c = await nav.pedir(confirmar.POST, '/api/v1/auth/mfa/alta/confirmar', { cuerpo: { codigo: codigoTotp(a.datos.secreto) } });
  if (c.estado !== 200) throw new Error(`No se pudo abrir la sesión de prueba (${c.estado})`);
  return { ...u, nav, secreto: a.datos.secreto as string, codigos: c.datos.codigosRecuperacion as string[] };
}

export async function consulta<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [r] = await pool().query(sql, params);
  return r as T[];
}
