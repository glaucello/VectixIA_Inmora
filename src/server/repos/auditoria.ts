import 'server-only';
import { ejecutar, type Ejecutor } from './tipos';

export async function registrar(
  ex: Ejecutor,
  d: { usuarioId: number | null; accion: string; detalle?: Record<string, unknown>; ip?: string | null },
): Promise<void> {
  await ejecutar(ex, 'INSERT INTO auditoria (usuario_id, accion, detalle, ip) VALUES (?, ?, ?, ?)', [
    d.usuarioId,
    d.accion,
    d.detalle ? JSON.stringify(d.detalle) : null,
    d.ip ?? null,
  ]);
}
