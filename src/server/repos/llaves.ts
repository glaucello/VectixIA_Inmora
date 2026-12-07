import 'server-only';
import type { EstadoLlave, Llave, LlaveAfuera, MovimientoLlave, MovimientoLlaveFila } from '@/dominio/medios';
import { condicionAlcance, type Alcance } from './propiedades';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

const ISO = (c: string) => `DATE_FORMAT(${c}, '%Y-%m-%dT%H:%i:%s.%fZ')`;

/** Último movimiento de cada llave (para saber quién la tiene y hasta cuándo). */
const ULTIMO = `LEFT JOIN llaves_movimientos um ON um.id = (SELECT MAX(x.id) FROM llaves_movimientos x WHERE x.llave_id = l.id)
  LEFT JOIN usuarios uq ON uq.id = um.usuario_id`;
const DATOS_ULTIMO = `COALESCE(uq.nombre, um.tercero) AS quien, ${ISO('um.creado_en')} AS desde, ${ISO('um.devolucion_prevista')} AS devolucion_prevista,
  (l.estado = 'retirada' AND um.devolucion_prevista IS NOT NULL AND um.devolucion_prevista < UTC_TIMESTAMP(3)) AS vencida`;

interface FilaLlave {
  id: number;
  propiedad_id: number;
  codigo: string;
  descripcion: string | null;
  estado: EstadoLlave;
  quien: string | null;
  desde: string | null;
  devolucion_prevista: string | null;
  vencida: number | null;
}

const afuera = (f: FilaLlave) => f.estado !== 'en_oficina';

export async function deLaPropiedad(ex: Ejecutor, propiedadId: number): Promise<Llave[]> {
  const ls = await filas<FilaLlave>(ex, `SELECT l.id, l.propiedad_id, l.codigo, l.descripcion, l.estado, ${DATOS_ULTIMO} FROM llaves l ${ULTIMO} WHERE l.propiedad_id = ? ORDER BY l.codigo`, [propiedadId]);
  if (!ls.length) return [];
  const movs = await filas<{ id: number; llave_id: number; tipo: MovimientoLlave; usuario: string | null; tercero: string | null; comentario: string | null; devolucion_prevista: string | null; registrado_por: string | null; fecha: string }>(
    ex,
    `SELECT m.id, m.llave_id, m.tipo, u.nombre AS usuario, m.tercero, m.comentario, ${ISO('m.devolucion_prevista')} AS devolucion_prevista, r.nombre AS registrado_por, ${ISO('m.creado_en')} AS fecha
       FROM llaves_movimientos m LEFT JOIN usuarios u ON u.id = m.usuario_id LEFT JOIN usuarios r ON r.id = m.registrado_por
      WHERE m.llave_id IN (${ls.map(() => '?').join(',')}) ORDER BY m.id DESC`,
    ls.map((l) => l.id),
  );
  return ls.map((l) => ({
    id: l.id,
    propiedadId: l.propiedad_id,
    codigo: l.codigo,
    descripcion: l.descripcion,
    estado: l.estado,
    quien: afuera(l) ? l.quien : null,
    desde: afuera(l) ? l.desde : null,
    devolucionPrevista: l.estado === 'retirada' ? l.devolucion_prevista : null,
    vencida: Number(l.vencida) === 1,
    movimientos: movs
      .filter((m) => m.llave_id === l.id)
      .slice(0, 10)
      .map(
        (m): MovimientoLlaveFila => ({
          id: m.id,
          tipo: m.tipo,
          usuario: m.usuario,
          tercero: m.tercero,
          comentario: m.comentario,
          devolucionPrevista: m.devolucion_prevista,
          registradoPor: m.registrado_por,
          fecha: m.fecha,
        }),
      ),
  }));
}

/** Llaves que no están en la oficina, dentro del alcance; primero las vencidas. */
export async function fueraDeOficina(ex: Ejecutor, alcance: Alcance): Promise<LlaveAfuera[]> {
  const a = condicionAlcance(alcance);
  const r = await filas<FilaLlave & { propiedad_codigo: string; propiedad: string }>(
    ex,
    `SELECT l.id, l.propiedad_id, l.codigo, l.descripcion, l.estado, ${DATOS_ULTIMO},
            p.codigo AS propiedad_codigo, CONCAT_WS(' · ', NULLIF(CONCAT_WS(' ', p.calle, p.altura), ''), ub.nombre) AS propiedad
       FROM llaves l JOIN propiedades p ON p.id = l.propiedad_id JOIN ubicaciones ub ON ub.id = p.ubicacion_id ${ULTIMO}
      WHERE l.estado <> 'en_oficina' AND p.eliminado_en IS NULL AND ${a.sql}
      ORDER BY vencida DESC, l.estado = 'retirada' DESC, um.devolucion_prevista IS NULL, um.devolucion_prevista, um.creado_en`,
    a.params,
  );
  return r.map((l) => ({
    id: l.id,
    codigo: l.codigo,
    descripcion: l.descripcion,
    estado: l.estado,
    propiedadId: l.propiedad_id,
    propiedadCodigo: l.propiedad_codigo,
    propiedad: l.propiedad,
    quien: l.quien,
    desde: l.desde,
    devolucionPrevista: l.estado === 'retirada' ? l.devolucion_prevista : null,
    vencida: Number(l.vencida) === 1,
  }));
}

export async function porId(ex: Ejecutor, id: number, bloquear = false): Promise<{ id: number; propiedadId: number; codigo: string; estado: EstadoLlave; sucursalId: number } | null> {
  const r = await fila<{ id: number; propiedad_id: number; codigo: string; estado: EstadoLlave; sucursal_id: number }>(
    ex,
    `SELECT id, propiedad_id, codigo, estado, sucursal_id FROM llaves WHERE id = ?${bloquear ? ' FOR UPDATE' : ''}`,
    [id],
  );
  return r && { id: r.id, propiedadId: r.propiedad_id, codigo: r.codigo, estado: r.estado, sucursalId: r.sucursal_id };
}

export async function codigoUsado(ex: Ejecutor, sucursalId: number, codigo: string, salvo?: number): Promise<string | null> {
  const r = await fila<{ codigo: string }>(
    ex,
    'SELECT p.codigo FROM llaves l JOIN propiedades p ON p.id = l.propiedad_id WHERE l.sucursal_id = ? AND l.codigo = ? AND l.id <> ?',
    [sucursalId, codigo, salvo ?? 0],
  );
  return r?.codigo ?? null;
}

export async function crear(ex: Ejecutor, d: { propiedadId: number; codigo: string; descripcion: string | null; sucursalId: number }): Promise<number> {
  return (await ejecutar(ex, 'INSERT INTO llaves (propiedad_id, codigo, descripcion, sucursal_id) VALUES (?, ?, ?, ?)', [d.propiedadId, d.codigo, d.descripcion, d.sucursalId])).insertId;
}

export async function editar(ex: Ejecutor, id: number, d: { codigo: string; descripcion: string | null }): Promise<void> {
  await ejecutar(ex, 'UPDATE llaves SET codigo = ?, descripcion = ? WHERE id = ?', [d.codigo, d.descripcion, id]);
}

export async function movimientos(ex: Ejecutor, llaveId: number): Promise<number> {
  return Number((await fila<{ n: number }>(ex, 'SELECT COUNT(*) AS n FROM llaves_movimientos WHERE llave_id = ?', [llaveId]))?.n ?? 0);
}

export async function borrar(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'DELETE FROM llaves WHERE id = ?', [id]);
}

export async function registrar(
  ex: Ejecutor,
  d: { llaveId: number; tipo: MovimientoLlave; usuarioId: number | null; tercero: string | null; comentario: string | null; devolucionPrevista: Date | null; registradoPor: number },
  estado: EstadoLlave,
): Promise<number> {
  const r = await ejecutar(
    ex,
    'INSERT INTO llaves_movimientos (llave_id, tipo, usuario_id, tercero, comentario, devolucion_prevista, registrado_por) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [d.llaveId, d.tipo, d.usuarioId, d.tercero, d.comentario, d.devolucionPrevista, d.registradoPor],
  );
  await ejecutar(ex, 'UPDATE llaves SET estado = ? WHERE id = ?', [estado, d.llaveId]);
  return r.insertId;
}

/** Retiros vencidos sin aviso: el último movimiento de una llave retirada, con la devolución prevista pasada. */
export async function vencidasSinAviso(ex: Ejecutor): Promise<{ movimientoId: number; llaveCodigo: string; propiedadId: number; propiedadCodigo: string; usuarioId: number | null; registradoPor: number | null; quien: string | null }[]> {
  const r = await filas<{ movimiento_id: number; llave_codigo: string; propiedad_id: number; propiedad_codigo: string; usuario_id: number | null; registrado_por: number | null; quien: string | null }>(
    ex,
    `SELECT um.id AS movimiento_id, l.codigo AS llave_codigo, p.id AS propiedad_id, p.codigo AS propiedad_codigo, um.usuario_id, um.registrado_por, COALESCE(uq.nombre, um.tercero) AS quien
       FROM llaves l JOIN propiedades p ON p.id = l.propiedad_id ${ULTIMO}
      WHERE l.estado = 'retirada' AND um.tipo = 'retiro' AND um.devolucion_prevista < UTC_TIMESTAMP(3) AND um.avisado_en IS NULL
      LIMIT 200`,
  );
  return r.map((x) => ({
    movimientoId: x.movimiento_id,
    llaveCodigo: x.llave_codigo,
    propiedadId: x.propiedad_id,
    propiedadCodigo: x.propiedad_codigo,
    usuarioId: x.usuario_id,
    registradoPor: x.registrado_por,
    quien: x.quien,
  }));
}

/** Marca el aviso; devuelve false si otro worker ya lo había marcado. */
export async function marcarAvisado(ex: Ejecutor, movimientoId: number): Promise<boolean> {
  return (await ejecutar(ex, 'UPDATE llaves_movimientos SET avisado_en = UTC_TIMESTAMP(3) WHERE id = ? AND avisado_en IS NULL', [movimientoId])).affectedRows === 1;
}

export async function notificar(ex: Ejecutor, usuarioIds: number[], n: { tipo: string; titulo: string; cuerpo: string; enlace: string }): Promise<void> {
  for (const id of new Set(usuarioIds)) {
    await ejecutar(ex, 'INSERT INTO notificaciones (usuario_id, tipo, titulo, cuerpo, enlace) SELECT id, ?, ?, ?, ? FROM usuarios WHERE id = ? AND activo = 1', [
      n.tipo,
      n.titulo.slice(0, 160),
      n.cuerpo.slice(0, 500),
      n.enlace,
      id,
    ]);
  }
}
