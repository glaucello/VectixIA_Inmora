import 'server-only';
import type { Dia, Totales } from '@/dominio/estadisticas';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// propiedad_estadisticas_diarias: una fila por propiedad y día de Argentina con movimiento. Se rehace
// el día entero cada vez (borrar e insertar), así que recalcular nunca suma dos veces.

const COLUMNAS = `CAST(SUM(vistas) AS UNSIGNED) AS vistas, CAST(SUM(visitantes) AS UNSIGNED) AS visitantes,
  CAST(SUM(favoritos) AS UNSIGNED) AS favoritos, CAST(SUM(consultas) AS UNSIGNED) AS consultas,
  CAST(SUM(clics_whatsapp) AS UNSIGNED) AS clicsWhatsapp, CAST(SUM(descargas_pdf) AS UNSIGNED) AS descargasPdf,
  CAST(SUM(visitas_realizadas) AS UNSIGNED) AS visitasRealizadas`;

const numeros = <T extends Totales>(f: T): T => {
  for (const k of ['vistas', 'visitantes', 'favoritos', 'consultas', 'clicsWhatsapp', 'descargasPdf', 'visitasRealizadas'] as const) f[k] = Number(f[k] ?? 0);
  return f;
};

/**
 * Rehace un día. Fuentes: eventos del portal sin robots (ya vienen de a uno por visitante y día),
 * consultas y pedidos de visita sobre la propiedad (de cualquier canal) y visitas que se hicieron.
 * Devuelve cuántas propiedades tuvieron movimiento.
 */
export async function consolidarDia(ex: Ejecutor, fecha: string, desde: Date, hasta: Date): Promise<number> {
  await ejecutar(ex, 'DELETE FROM propiedad_estadisticas_diarias WHERE fecha = ?', [fecha]);
  const r = await ejecutar(
    ex,
    `INSERT INTO propiedad_estadisticas_diarias
       (propiedad_id, fecha, vistas, visitantes, favoritos, consultas, clics_whatsapp, descargas_pdf, visitas_realizadas)
     SELECT t.propiedad_id, ?, SUM(t.vistas), SUM(t.visitantes), SUM(t.favoritos), SUM(t.consultas), SUM(t.wa), SUM(t.pdf), SUM(t.visitas)
       FROM (
         SELECT propiedad_id, SUM(tipo = 'vista_ficha') AS vistas, COUNT(DISTINCT visitante) AS visitantes,
                SUM(tipo = 'favorito') AS favoritos, 0 AS consultas, SUM(tipo = 'clic_whatsapp') AS wa,
                SUM(tipo = 'descarga_pdf') AS pdf, 0 AS visitas
           FROM eventos_portal
          WHERE es_bot = 0 AND propiedad_id IS NOT NULL AND creado_en >= ? AND creado_en < ?
          GROUP BY propiedad_id
         UNION ALL
         SELECT propiedad_id, 0, 0, 0, COUNT(*), 0, 0, 0
           FROM consultas
          WHERE propiedad_id IS NOT NULL AND tipo IN ('consulta', 'solicitud_visita') AND creado_en >= ? AND creado_en < ?
          GROUP BY propiedad_id
         UNION ALL
         SELECT propiedad_id, 0, 0, 0, 0, 0, 0, COUNT(*)
           FROM visitas
          WHERE estado = 'realizada' AND inicio >= ? AND inicio < ?
          GROUP BY propiedad_id
       ) t
      JOIN propiedades p ON p.id = t.propiedad_id
      GROUP BY t.propiedad_id`,
    [fecha, desde, hasta, desde, hasta, desde, hasta],
  );
  return r.affectedRows;
}

/** Días con movimiento de una propiedad entre dos fechas (incluidas). */
export async function serie(ex: Ejecutor, propiedadId: number, desde: string, hasta: string): Promise<Dia[]> {
  const r = await filas<Dia>(
    ex,
    `SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, ${COLUMNAS}
       FROM propiedad_estadisticas_diarias
      WHERE propiedad_id = ? AND fecha BETWEEN ? AND ?
      GROUP BY fecha ORDER BY fecha`,
    [propiedadId, desde, hasta],
  );
  return r.map(numeros);
}

export async function totales(ex: Ejecutor, propiedadId: number, desde: string, hasta: string): Promise<Totales> {
  const r = await fila<Totales>(ex, `SELECT ${COLUMNAS} FROM propiedad_estadisticas_diarias WHERE propiedad_id = ? AND fecha BETWEEN ? AND ?`, [propiedadId, desde, hasta]);
  return numeros(r ?? ({} as Totales));
}

export interface FilaCartera extends Totales {
  id: number;
  codigo: string;
  titulo: string | null;
  ambientes: number | null;
  tipo: string;
  ubicacion: string;
}

/** Propiedades con más vistas en el período, para el panel. */
export async function masVistas(ex: Ejecutor, desde: string, hasta: string, limite: number): Promise<FilaCartera[]> {
  const r = await filas<FilaCartera>(
    ex,
    `SELECT p.id, p.codigo, p.titulo, p.ambientes, t.nombre AS tipo, u.nombre AS ubicacion, ${COLUMNAS}
       FROM propiedad_estadisticas_diarias e
       JOIN propiedades p ON p.id = e.propiedad_id AND p.eliminado_en IS NULL
       JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id
       JOIN ubicaciones u ON u.id = p.ubicacion_id
      WHERE e.fecha BETWEEN ? AND ?
      GROUP BY p.id, p.codigo, p.titulo, p.ambientes, t.nombre, u.nombre
     HAVING vistas > 0
      ORDER BY vistas DESC, consultas DESC, p.id
      LIMIT ${Math.trunc(limite)}`,
    [desde, hasta],
  );
  return r.map(numeros);
}

/** Borra de a tandas los eventos crudos viejos (lo consolidado queda). */
export async function purgarEventos(ex: Ejecutor, antesDe: Date): Promise<number> {
  return (await ejecutar(ex, 'DELETE FROM eventos_portal WHERE creado_en < ? ORDER BY id LIMIT 5000', [antesDe])).affectedRows;
}
