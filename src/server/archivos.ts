import 'server-only';
import path from 'node:path';
import { ErrorApp } from './servicios/errores';

// Archivos subidos (logos, más adelante fotos y documentos). Fuera de public/: se sirven por rutas
// que controlan permisos y tipo. UPLOADS_DIR en el servidor; ./uploads en la PC (no va al repo).

export function carpetaAdjuntos(): string {
  // turbopackIgnore: la carpeta se decide al ejecutar; sin esto el build copia todo el proyecto al servidor.
  return path.resolve(/* turbopackIgnore: true */ process.env.UPLOADS_DIR || 'uploads');
}

/** Ruta absoluta de un archivo guardado, garantizando que quede dentro de la subcarpeta indicada. */
export function rutaSegura(subcarpeta: string, relativa: string): string {
  const base = path.join(/* turbopackIgnore: true */ carpetaAdjuntos(), subcarpeta);
  const ruta = path.resolve(/* turbopackIgnore: true */ carpetaAdjuntos(), relativa);
  if (!ruta.startsWith(base + path.sep)) throw new ErrorApp(400, 'ruta_invalida', 'Ruta de archivo inválida.');
  return ruta;
}
