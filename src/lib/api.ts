// Cliente HTTP del navegador. Solo habla con /api/v1: nunca con MySQL (PLAN.md 4.3).
// Si el token de acceso venció (401), renueva la sesión una vez y repite el pedido.

export class ErrorApi extends Error {
  constructor(
    public readonly estado: number,
    public readonly codigo: string,
    mensaje: string,
    public readonly campos?: { campo: string; mensaje: string }[],
  ) {
    super(mensaje);
  }
}

async function enviar(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    credentials: 'same-origin',
    // Con FormData (adjuntos) el navegador arma el Content-Type con su separador.
    headers: {
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      Accept: 'application/json',
      ...init.headers,
    },
  });
}

let renovando: Promise<boolean> | null = null;
function renovar(): Promise<boolean> {
  // Un solo pedido de renovación aunque varios fallen a la vez.
  renovando ??= enviar('/api/v1/auth/renovar', { method: 'POST' })
    .then((r) => r.ok)
    .finally(() => setTimeout(() => (renovando = null), 0));
  return renovando;
}

export async function api<T>(url: string, init: RequestInit & { sinRenovar?: boolean } = {}): Promise<T> {
  let r = await enviar(url, init);
  if (r.status === 401 && !init.sinRenovar) {
    await renovar();
    // Se repite aunque la renovación haya fallado: otra pestaña pudo haber renovado las cookies.
    r = await enviar(url, init);
    if (r.status === 401) {
      // Recarga completa a propósito: descarta la caché del cliente de la sesión anterior.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/login');
    }
  }
  const datos = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    const e = datos?.error;
    throw new ErrorApi(r.status, e?.codigo ?? 'desconocido', e?.mensaje ?? 'No se pudo completar la acción.', e?.campos);
  }
  return datos as T;
}

export const post = <T>(url: string, cuerpo?: unknown, opciones: { sinRenovar?: boolean } = {}) =>
  api<T>(url, { method: 'POST', body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), ...opciones });

export const patch = <T>(url: string, cuerpo: unknown) => api<T>(url, { method: 'PATCH', body: JSON.stringify(cuerpo) });

export const put = <T>(url: string, cuerpo: unknown) => api<T>(url, { method: 'PUT', body: JSON.stringify(cuerpo) });

export const borrar = <T>(url: string) => api<T>(url, { method: 'DELETE' });

export const subirArchivo = <T>(url: string, datos: FormData) => api<T>(url, { method: 'POST', body: datos });

/** Mensaje para mostrar: el de la API si lo hay; si no, uno genérico. */
export const mensajeError = (e: unknown) =>
  e instanceof ErrorApi ? e.message : 'No pudimos conectar con el servidor. Probá de nuevo.';
