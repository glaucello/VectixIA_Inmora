import 'server-only';
import { ejecutar, type Ejecutor } from './tipos';

export async function registrar(
  ex: Ejecutor,
  d: {
    usuarioId: number | null;
    accion: string;
    /** Qué se tocó (p. ej. 'manual_marca') y su id. */
    entidad?: string;
    entidadId?: number;
    antes?: unknown;
    despues?: unknown;
    detalle?: Record<string, unknown>;
    ip?: string | null;
  },
): Promise<void> {
  const json = (v: unknown) => (v === undefined ? null : JSON.stringify(v));
  await ejecutar(ex, 'INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id, antes, despues, detalle, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    d.usuarioId,
    d.accion,
    d.entidad ?? null,
    d.entidadId ?? null,
    json(d.antes),
    json(d.despues),
    json(d.detalle),
    d.ip ?? null,
  ]);
}
