import 'server-only';
import type { Moneda, Operacion, Periodo } from '@/dominio/propiedades';
import type { EstadoTermometro } from '@/dominio/termometro';
import { condicionAlcance, type Alcance } from './propiedades';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// propiedad_termometro (migración 020): el diagnóstico diario de cada propiedad publicada. Las cifras
// salen de propiedad_estadisticas_diarias; los precios, de propiedad_operaciones.

export interface ActividadPropiedad {
  id: number;
  codigo: string;
  publicadaEn: Date;
  destinos: number[];
  vistas: number;
  consultas: number;
  visitas: number;
}

/** Las publicadas (activas) con lo que pasó entre `desde` y `hasta` (días de Argentina, inclusive). */
export async function actividad(ex: Ejecutor, desde: string, hasta: string, propiedadId: number | null = null): Promise<ActividadPropiedad[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.codigo, p.publicada_en, p.responsable_id, p.captador_id,
            CAST(COALESCE(SUM(e.vistas), 0) AS UNSIGNED) AS vistas,
            CAST(COALESCE(SUM(e.consultas), 0) AS UNSIGNED) AS consultas,
            CAST(COALESCE(SUM(e.visitas_realizadas), 0) AS UNSIGNED) AS visitas
       FROM propiedades p
       LEFT JOIN propiedad_estadisticas_diarias e ON e.propiedad_id = p.id AND e.fecha BETWEEN ? AND ?
      WHERE p.estado = 'activa' AND p.publicada_en IS NOT NULL AND p.eliminado_en IS NULL
        ${propiedadId === null ? '' : 'AND p.id = ?'}
      GROUP BY p.id, p.codigo, p.publicada_en, p.responsable_id, p.captador_id`,
    propiedadId === null ? [desde, hasta] : [desde, hasta, propiedadId],
  );
  return r.map((x) => ({
    id: Number(x.id),
    codigo: String(x.codigo),
    publicadaEn: x.publicada_en as Date,
    // Avisa a quien la atiende; si no hay responsable, al captador.
    destinos: [x.responsable_id ?? x.captador_id].filter((v) => v !== null && v !== undefined).map(Number),
    vistas: Number(x.vistas),
    consultas: Number(x.consultas),
    visitas: Number(x.visitas),
  }));
}

export interface EstadoGuardado {
  propiedadId: number;
  estado: EstadoTermometro;
  desde: string;
  avisoEstado: string | null;
  avisoEn: Date | null;
}

export async function guardados(ex: Ejecutor): Promise<Map<number, EstadoGuardado>> {
  const r = await filas<Record<string, unknown>>(ex, "SELECT propiedad_id, estado, DATE_FORMAT(desde, '%Y-%m-%d') AS desde, aviso_estado, aviso_en FROM propiedad_termometro");
  return new Map(
    r.map((x) => [
      Number(x.propiedad_id),
      { propiedadId: Number(x.propiedad_id), estado: x.estado as EstadoTermometro, desde: String(x.desde), avisoEstado: (x.aviso_estado as string | null) ?? null, avisoEn: (x.aviso_en as Date | null) ?? null },
    ]),
  );
}

export async function guardar(ex: Ejecutor, d: { propiedadId: number; estado: EstadoTermometro; desde: string; vistas: number; consultas: number; visitas: number }): Promise<void> {
  await ejecutar(
    ex,
    `INSERT INTO propiedad_termometro (propiedad_id, estado, desde, vistas, consultas, visitas, calculado_en) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE estado = VALUES(estado), desde = VALUES(desde), vistas = VALUES(vistas), consultas = VALUES(consultas),
                             visitas = VALUES(visitas), calculado_en = VALUES(calculado_en)`,
    [d.propiedadId, d.estado, d.desde, d.vistas, d.consultas, d.visitas],
  );
}

export async function marcarAviso(ex: Ejecutor, propiedadId: number, estado: EstadoTermometro): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedad_termometro SET aviso_estado = ?, aviso_en = CURRENT_TIMESTAMP(3) WHERE propiedad_id = ?', [estado, propiedadId]);
}

/** Las que dejaron de estar publicadas no tienen termómetro. */
export async function borrarSalvo(ex: Ejecutor, ids: number[]): Promise<number> {
  const sql = ids.length ? `DELETE FROM propiedad_termometro WHERE propiedad_id NOT IN (${ids.map(() => '?').join(',')})` : 'DELETE FROM propiedad_termometro';
  return (await ejecutar(ex, sql, ids)).affectedRows;
}

export interface FilaRevisar {
  id: number;
  codigo: string;
  titulo: string;
  estado: EstadoTermometro;
  desde: string;
  vistas: number;
  consultas: number;
  visitas: number;
  responsable: string | null;
}

/** Las que piden atención, dentro del alcance de quien mira; las más viejas en ese estado primero. */
export async function paraRevisar(ex: Ejecutor, a: Alcance, estados: readonly EstadoTermometro[], limite: number): Promise<{ filas: FilaRevisar[]; total: number }> {
  const c = condicionAlcance(a);
  const en = estados.map(() => '?').join(',');
  const desde = `FROM propiedad_termometro t
       JOIN propiedades p ON p.id = t.propiedad_id AND p.eliminado_en IS NULL AND p.estado = 'activa'
      WHERE t.estado IN (${en}) AND ${c.sql}`;
  const [r, total] = await Promise.all([
    filas<Record<string, unknown>>(
      ex,
      `SELECT p.id, p.codigo, COALESCE(p.titulo, CONCAT(tp.nombre, ' en ', SUBSTRING_INDEX(u.nombre, ',', 1))) AS titulo, t.estado,
              DATE_FORMAT(t.desde, '%Y-%m-%d') AS desde, t.vistas, t.consultas, t.visitas,
              (SELECT us.nombre FROM usuarios us WHERE us.id = COALESCE(p.responsable_id, p.captador_id)) AS responsable
         FROM propiedad_termometro t
         JOIN propiedades p ON p.id = t.propiedad_id AND p.eliminado_en IS NULL AND p.estado = 'activa'
         JOIN tipos_propiedad tp ON tp.id = p.tipo_propiedad_id
         JOIN ubicaciones u ON u.id = p.ubicacion_id
        WHERE t.estado IN (${en}) AND ${c.sql}
        ORDER BY t.desde, t.vistas DESC, p.id
        LIMIT ${Math.trunc(limite)}`,
      [...estados, ...c.params],
    ),
    fila<{ n: number }>(ex, `SELECT COUNT(*) AS n ${desde}`, [...estados, ...c.params]),
  ]);
  return {
    filas: r.map((x) => ({
      id: Number(x.id),
      codigo: String(x.codigo),
      titulo: String(x.titulo),
      estado: x.estado as EstadoTermometro,
      desde: String(x.desde),
      vistas: Number(x.vistas),
      consultas: Number(x.consultas),
      visitas: Number(x.visitas),
      responsable: (x.responsable as string | null) ?? null,
    })),
    total: Number(total?.n ?? 0),
  };
}

export interface OperacionConPrecio {
  operacion: Operacion;
  moneda: Moneda;
  periodo: Periodo;
  precio: number;
  supCubierta: number | null;
  /** Último cambio de precio de esta operación (o null si nunca cambió). */
  cambioEn: Date | null;
}

export async function operacionesDe(ex: Ejecutor, propiedadId: number): Promise<OperacionConPrecio[]> {
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT o.operacion, o.moneda, o.periodo_precio AS periodo, o.precio, p.sup_cubierta_m2,
            (SELECT MAX(h.creado_en) FROM propiedad_precios_historial h WHERE h.operacion_id = o.id AND h.precio_anterior IS NOT NULL) AS cambio_en
       FROM propiedad_operaciones o JOIN propiedades p ON p.id = o.propiedad_id
      WHERE o.propiedad_id = ? AND o.precio IS NOT NULL
      ORDER BY FIELD(o.operacion, 'venta', 'alquiler', 'alquiler_temporario')`,
    [propiedadId],
  );
  return r.map((x) => ({
    operacion: x.operacion as Operacion,
    moneda: x.moneda as Moneda,
    periodo: x.periodo as Periodo,
    precio: Number(x.precio),
    supCubierta: x.sup_cubierta_m2 === null ? null : Number(x.sup_cubierta_m2),
    cambioEn: (x.cambio_en as Date | null) ?? null,
  }));
}

/**
 * Precio por m² cubierto de las parecidas de la cartera: mismo tipo, operación, moneda y período, en
 * la misma zona o en las vecinas (mismo partido o comuna), publicadas, reservadas o ya cerradas.
 * Las pendientes y los borradores no cuentan: su precio todavía no pasó por nadie.
 */
export async function comparablesM2(ex: Ejecutor, propiedadId: number, o: { operacion: Operacion; moneda: Moneda; periodo: Periodo }): Promise<number[]> {
  const r = await filas<{ m2: number }>(
    ex,
    `SELECT c.precio / p.sup_cubierta_m2 AS m2
       FROM propiedades s
       JOIN ubicaciones su ON su.id = s.ubicacion_id
       JOIN propiedades p ON p.tipo_propiedad_id = s.tipo_propiedad_id AND p.id <> s.id AND p.eliminado_en IS NULL
       JOIN ubicaciones u ON u.id = p.ubicacion_id
       JOIN propiedad_operaciones c ON c.propiedad_id = p.id AND c.operacion = ? AND c.moneda = ? AND c.periodo_precio = ? AND c.precio IS NOT NULL
      WHERE s.id = ?
        AND p.estado IN ('activa','reservada','vendida','alquilada')
        AND p.sup_cubierta_m2 > 0
        AND (p.ubicacion_id = s.ubicacion_id OR u.padre_id = su.padre_id OR u.padre_id = s.ubicacion_id OR p.ubicacion_id = su.padre_id)
      ORDER BY (p.ubicacion_id = s.ubicacion_id) DESC, ABS(p.sup_cubierta_m2 - COALESCE(s.sup_cubierta_m2, p.sup_cubierta_m2)), p.id DESC
      LIMIT 40`,
    [o.operacion, o.moneda, o.periodo, propiedadId],
  );
  return r.map((x) => Number(x.m2));
}
