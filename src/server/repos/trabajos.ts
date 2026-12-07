import 'server-only';
import { ejecutar, fila, type Ejecutor } from './tipos';

export interface TrabajoFila {
  id: number;
  tipo: string;
  carga: unknown;
  intentos: number;
  max_intentos: number;
}

/** Encola un trabajo. Con clave, si ya existe uno con esa clave no se duplica (devuelve el existente). */
export async function encolar(
  ex: Ejecutor,
  d: { tipo: string; carga: unknown; clave?: string | null; prioridad?: number; maxIntentos?: number; demoraSegundos?: number },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO trabajos (tipo, carga, clave, prioridad, max_intentos, proximo_intento)
     VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3) + INTERVAL ? SECOND)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [d.tipo, JSON.stringify(d.carga), d.clave ?? null, d.prioridad ?? 5, d.maxIntentos ?? 5, d.demoraSegundos ?? 0],
  );
  return Number(r.insertId);
}

/**
 * Toma el próximo trabajo listo y lo marca "en curso" por unos minutos. SKIP LOCKED: si corren
 * dos workers, nunca toman el mismo. Hay que llamarlo dentro de una transacción.
 */
export async function tomar(ex: Ejecutor, minutosBloqueo: number): Promise<TrabajoFila | null> {
  const t = await fila<TrabajoFila>(
    ex,
    `SELECT id, tipo, carga, intentos, max_intentos FROM trabajos
      WHERE estado = 'pendiente' AND proximo_intento <= UTC_TIMESTAMP(3)
      ORDER BY prioridad, proximo_intento, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
  );
  if (!t) return null;
  await ejecutar(
    ex,
    `UPDATE trabajos SET estado = 'en_curso', intentos = intentos + 1, bloqueado_hasta = UTC_TIMESTAMP(3) + INTERVAL ? MINUTE WHERE id = ?`,
    [minutosBloqueo, t.id],
  );
  return { ...t, id: Number(t.id), intentos: Number(t.intentos) + 1, max_intentos: Number(t.max_intentos), carga: typeof t.carga === 'string' ? JSON.parse(t.carga) : t.carga };
}

/** Terminado. La carga se puede reemplazar (p. ej. para no dejar guardado un enlace con token). */
export async function completar(ex: Ejecutor, id: number, cargaFinal?: unknown): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE trabajos SET estado = 'hecho', terminado_en = UTC_TIMESTAMP(3), bloqueado_hasta = NULL, ultimo_error = NULL,
       carga = COALESCE(?, carga) WHERE id = ?`,
    [cargaFinal === undefined ? null : JSON.stringify(cargaFinal), id],
  );
}

/** Falló: vuelve a la cola después de la espera indicada, o queda "fallido" si no hay más intentos. */
export async function fallar(ex: Ejecutor, id: number, error: string, esperaSegundos: number | null, cargaFinal?: unknown): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE trabajos
        SET estado = IF(? IS NULL, 'fallido', 'pendiente'),
            proximo_intento = IF(? IS NULL, proximo_intento, UTC_TIMESTAMP(3) + INTERVAL ? SECOND),
            terminado_en = IF(? IS NULL, UTC_TIMESTAMP(3), NULL),
            bloqueado_hasta = NULL, ultimo_error = ?, carga = COALESCE(?, carga)
      WHERE id = ?`,
    [esperaSegundos, esperaSegundos, esperaSegundos ?? 0, esperaSegundos, error.slice(0, 500), cargaFinal === undefined ? null : JSON.stringify(cargaFinal), id],
  );
}

/** Trabajos "en curso" cuyo bloqueo venció (el worker se cortó a mitad): vuelven a la cola. */
export async function rescatarVencidos(ex: Ejecutor): Promise<number> {
  const r = await ejecutar(
    ex,
    `UPDATE trabajos SET estado = 'pendiente', bloqueado_hasta = NULL, ultimo_error = 'El worker se interrumpió; se reintenta.'
      WHERE estado = 'en_curso' AND bloqueado_hasta < UTC_TIMESTAMP(3)`,
  );
  return r.affectedRows;
}
