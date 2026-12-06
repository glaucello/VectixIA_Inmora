import 'server-only';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

/** Pool o conexión dentro de una transacción: los repositorios aceptan ambos. */
export type Ejecutor = Pool | PoolConnection;

export async function filas<T>(ex: Ejecutor, sql: string, params: unknown[] = []): Promise<T[]> {
  const [r] = await ex.execute<RowDataPacket[]>(sql, params as never[]);
  return r as unknown as T[];
}

export async function fila<T>(ex: Ejecutor, sql: string, params: unknown[] = []): Promise<T | null> {
  const r = await filas<T>(ex, sql, params);
  return r[0] ?? null;
}

export async function ejecutar(ex: Ejecutor, sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const [r] = await ex.execute<ResultSetHeader>(sql, params as never[]);
  return r;
}
