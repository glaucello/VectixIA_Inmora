import 'server-only';
import { ejecutar, fila, type Ejecutor } from './tipos';

// Parámetros tipados de la instalación (tabla parametros, migración 002). El código define las
// claves y su valor por defecto: si alguien borra la fila, se usa el defecto.

export async function leer<T>(ex: Ejecutor, clave: string, defecto: T): Promise<T> {
  const f = await fila<{ valor: unknown }>(ex, 'SELECT valor FROM parametros WHERE clave = ?', [clave]);
  if (!f) return defecto;
  const v = typeof f.valor === 'string' ? (JSON.parse(f.valor) as unknown) : f.valor;
  return typeof v === typeof defecto ? (v as T) : defecto;
}

export async function guardar(ex: Ejecutor, clave: string, valor: unknown, usuarioId: number): Promise<void> {
  await ejecutar(
    ex,
    'INSERT INTO parametros (clave, valor, actualizado_por) VALUES (?, CAST(? AS JSON), ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor), actualizado_por = VALUES(actualizado_por)',
    [clave, JSON.stringify(valor), usuarioId],
  );
}
