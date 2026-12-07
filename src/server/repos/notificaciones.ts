import 'server-only';
import { ejecutar, type Ejecutor } from './tipos';

/** Aviso en la campana para cada usuario activo que tiene un permiso. Devuelve a cuántos. */
export async function paraPermiso(ex: Ejecutor, permiso: string, n: { tipo: string; titulo: string; cuerpo?: string; enlace?: string }): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO notificaciones (usuario_id, tipo, titulo, cuerpo, enlace)
     SELECT DISTINCT u.id, ?, ?, ?, ?
       FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND rp.permiso_clave = ?`,
    [n.tipo, n.titulo.slice(0, 160), n.cuerpo?.slice(0, 500) ?? null, n.enlace ?? null, permiso],
  );
  return r.affectedRows;
}
