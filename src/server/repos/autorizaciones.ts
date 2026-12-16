import 'server-only';
import type { Autorizacion, EstadoAutorizacion } from '@/dominio/autorizaciones';
import type { Moneda, Operacion } from '@/dominio/propiedades';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

interface FilaAut {
  id: number;
  propiedad_id: number;
  operacion: Operacion;
  exclusiva: number;
  desde: string;
  hasta: string;
  honorarios_pct: string | null;
  honorarios_monto: string | null;
  honorarios_moneda: Moneda | null;
  archivo: string | null;
  estado: EstadoAutorizacion;
  cargado: string | null;
  creado_en: Date;
}

const COLS = `a.id, a.propiedad_id, a.operacion, a.exclusiva, DATE_FORMAT(a.desde, '%Y-%m-%d') desde, DATE_FORMAT(a.hasta, '%Y-%m-%d') hasta,
  a.honorarios_pct, a.honorarios_monto, a.honorarios_moneda, a.archivo, a.estado, a.creado_en,
  u.nombre cargado`;
const DESDE = 'FROM autorizaciones a LEFT JOIN usuarios u ON u.id = a.cargado_por';

const num = (v: string | null) => (v === null ? null : Number(v));
const aAut = (f: FilaAut): Autorizacion & { propiedadId: number; archivo: string | null } => ({
  id: f.id,
  propiedadId: f.propiedad_id,
  operacion: f.operacion,
  exclusiva: f.exclusiva === 1,
  desde: f.desde,
  hasta: f.hasta,
  honorariosPct: num(f.honorarios_pct),
  honorariosMonto: num(f.honorarios_monto),
  honorariosMoneda: f.honorarios_moneda,
  conArchivo: f.archivo !== null,
  archivo: f.archivo,
  estado: f.estado,
  cargadoPor: f.cargado || null,
  creadoEn: f.creado_en.toISOString(),
});

export async function deLaPropiedad(ex: Ejecutor, propiedadId: number): Promise<Autorizacion[]> {
  const r = await filas<FilaAut>(ex, `SELECT ${COLS} ${DESDE} WHERE a.propiedad_id = ? ORDER BY a.estado = 'vigente' DESC, a.hasta DESC, a.id DESC`, [propiedadId]);
  return r.map((f) => {
    const { propiedadId: _p, archivo: _a, ...x } = aAut(f);
    return x;
  });
}

export async function porId(ex: Ejecutor, id: number, paraActualizar = false) {
  const r = await fila<FilaAut>(ex, `SELECT ${COLS} ${DESDE} WHERE a.id = ?${paraActualizar ? ' FOR UPDATE OF a' : ''}`, [id]);
  return r && aAut(r);
}

export interface DatosAut {
  operacion: Operacion;
  exclusiva: boolean;
  desde: string;
  hasta: string;
  honorariosPct: number | null;
  honorariosMonto: number | null;
  honorariosMoneda: Moneda | null;
}

export async function crear(ex: Ejecutor, propiedadId: number, d: DatosAut, cargadoPor: number): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO autorizaciones (propiedad_id, operacion, exclusiva, desde, hasta, honorarios_pct, honorarios_monto, honorarios_moneda, cargado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [propiedadId, d.operacion, d.exclusiva ? 1 : 0, d.desde, d.hasta, d.honorariosPct, d.honorariosMonto, d.honorariosMoneda, cargadoPor],
  );
  return Number(r.insertId);
}

export async function editar(ex: Ejecutor, id: number, d: DatosAut): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE autorizaciones SET operacion = ?, exclusiva = ?, desde = ?, hasta = ?, honorarios_pct = ?, honorarios_monto = ?, honorarios_moneda = ?,
            ultimo_aviso_dias = NULL WHERE id = ?`,
    [d.operacion, d.exclusiva ? 1 : 0, d.desde, d.hasta, d.honorariosPct, d.honorariosMonto, d.honorariosMoneda, id],
  );
}

export async function cambiarEstado(ex: Ejecutor, id: number, estado: EstadoAutorizacion): Promise<void> {
  await ejecutar(ex, 'UPDATE autorizaciones SET estado = ? WHERE id = ?', [estado, id]);
}

export async function fijarArchivo(ex: Ejecutor, id: number, archivo: string | null): Promise<void> {
  await ejecutar(ex, 'UPDATE autorizaciones SET archivo = ? WHERE id = ?', [archivo, id]);
}

/** ¿Hay otra autorización vigente para la misma operación que se superpone en fechas? */
export async function superpuesta(ex: Ejecutor, propiedadId: number, d: Pick<DatosAut, 'operacion' | 'desde' | 'hasta'>, salvo: number | null): Promise<string | null> {
  const r = await fila<{ hasta: string }>(
    ex,
    `SELECT DATE_FORMAT(hasta, '%d/%m/%Y') hasta FROM autorizaciones
      WHERE propiedad_id = ? AND operacion = ? AND estado = 'vigente' AND desde <= ? AND hasta >= ? AND id <> ? LIMIT 1`,
    [propiedadId, d.operacion, d.hasta, d.desde, salvo ?? 0],
  );
  return r?.hasta ?? null;
}

// ── Avisos (worker) ───────────────────────────────────────────────────────────

/**
 * Vigentes con fecha de fin anterior a hoy pasan a vencidas. Devuelve las que vencieron, para avisar
 * (las de propiedades dadas de baja vencen igual, sin aviso).
 */
export async function vencer(ex: Ejecutor, hoy: string): Promise<AutParaAviso[]> {
  const r = await paraAviso(ex, "a.estado = 'vigente' AND a.hasta < ?", [hoy], true);
  await ejecutar(ex, "UPDATE autorizaciones SET estado = 'vencida' WHERE estado = 'vigente' AND hasta < ?", [hoy]);
  return r;
}

/** Vigentes que vencen dentro de los próximos 30 días y no recibieron todavía el aviso de su tramo. */
export async function porVencer(ex: Ejecutor, hoy: string, maxDias: number): Promise<AutParaAviso[]> {
  return paraAviso(ex, "a.estado = 'vigente' AND a.hasta >= ? AND a.hasta <= ? + INTERVAL ? DAY", [hoy, hoy, maxDias]);
}

/** Marca el tramo avisado solo si sigue pendiente (dos workers no avisan dos veces). */
export async function marcarAviso(ex: Ejecutor, id: number, tramo: number): Promise<boolean> {
  const r = await ejecutar(ex, "UPDATE autorizaciones SET ultimo_aviso_dias = ? WHERE id = ? AND estado = 'vigente' AND (ultimo_aviso_dias IS NULL OR ultimo_aviso_dias > ?)", [tramo, id, tramo]);
  return r.affectedRows === 1;
}

export interface AutParaAviso {
  id: number;
  propiedadId: number;
  codigo: string;
  operacion: Operacion;
  hasta: string;
  ultimoAviso: number | null;
  destinos: number[];
}

async function paraAviso(ex: Ejecutor, donde: string, params: unknown[], paraActualizar = false): Promise<AutParaAviso[]> {
  const r = await filas<{ id: number; propiedad_id: number; codigo: string; operacion: Operacion; hasta: string; ultimo_aviso_dias: number | null; captador_id: number | null; responsable_id: number | null; cargado_por: number | null }>(
    ex,
    `SELECT a.id, a.propiedad_id, p.codigo, a.operacion, DATE_FORMAT(a.hasta, '%Y-%m-%d') hasta, a.ultimo_aviso_dias, p.captador_id, p.responsable_id, a.cargado_por
       FROM autorizaciones a JOIN propiedades p ON p.id = a.propiedad_id
      WHERE ${donde} AND p.estado <> 'baja'
      ORDER BY a.hasta, a.id${paraActualizar ? ' FOR UPDATE OF a' : ''}`,
    params,
  );
  return r.map((f) => ({
    id: f.id,
    propiedadId: f.propiedad_id,
    codigo: f.codigo,
    operacion: f.operacion,
    hasta: f.hasta,
    ultimoAviso: f.ultimo_aviso_dias,
    // A quién: captador y responsable; si no hay ninguno, quien la cargó.
    destinos: [...new Set([f.captador_id, f.responsable_id].filter((x): x is number => x !== null))].concat(f.captador_id === null && f.responsable_id === null && f.cargado_por !== null ? [f.cargado_por] : []),
  }));
}
