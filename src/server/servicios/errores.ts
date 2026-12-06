// Errores de negocio con su código HTTP. Los Route Handlers los traducen a JSON.
export class ErrorApp extends Error {
  constructor(
    public readonly estado: number,
    public readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorApp';
  }
}

export const noAutenticado = () => new ErrorApp(401, 'no_autenticado', 'Tu sesión venció. Volvé a iniciar sesión.');
export const prohibido = () => new ErrorApp(403, 'prohibido', 'No tenés permiso para esta acción.');

/** Para páginas: un "no encontrado" del servicio se vuelve null (la página responde 404). */
export async function o404<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ErrorApp && e.estado === 404) return null;
    throw e;
  }
}
