import 'server-only';
import type {
  CambioEstado,
  CambioPrecio,
  DatosPropiedad,
  EstadoPropiedad,
  FilaPropiedad,
  FiltrosPropiedades,
  Moneda,
  Operacion,
  OperacionPropiedad,
  Periodo,
  Propiedad,
} from '@/dominio/propiedades';
import { POR_PAGINA, tituloPorDefecto } from '@/dominio/propiedades';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

/** Qué propiedades puede ver o tocar alguien según el alcance de su permiso. */
export type Alcance = { tipo: 'todos' } | { tipo: 'sucursal'; sucursalId: number } | { tipo: 'propios'; usuarioId: number };

export function condicionAlcance(a: Alcance): { sql: string; params: unknown[] } {
  if (a.tipo === 'sucursal') return { sql: 'p.sucursal_id = ?', params: [a.sucursalId] };
  if (a.tipo === 'propios') return { sql: '(p.captador_id = ? OR p.responsable_id = ? OR p.creado_por = ?)', params: [a.usuarioId, a.usuarioId, a.usuarioId] };
  return { sql: '1 = 1', params: [] };
}

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const b = (v: unknown) => Number(v) === 1;
const punto = (lat: number, lon: number) => `POINT(${lat} ${lon})`;

/** Columnas de propiedades en el orden de DatosPropiedad (sin operaciones ni amenities). */
const CAMPOS: [keyof DatosPropiedad, string][] = [
  ['tipoId', 'tipo_propiedad_id'],
  ['ubicacionId', 'ubicacion_id'],
  ['titulo', 'titulo'],
  ['descripcion', 'descripcion'],
  ['calle', 'calle'],
  ['altura', 'altura'],
  ['piso', 'piso'],
  ['depto', 'depto'],
  ['entreCalles', 'entre_calles'],
  ['codigoPostal', 'codigo_postal'],
  ['ubicacionPublica', 'ubicacion_publica'],
  ['ambientes', 'ambientes'],
  ['dormitorios', 'dormitorios'],
  ['banos', 'banos'],
  ['toilettes', 'toilettes'],
  ['cocheras', 'cocheras'],
  ['supTotal', 'sup_total_m2'],
  ['supCubierta', 'sup_cubierta_m2'],
  ['supSemicubierta', 'sup_semicubierta_m2'],
  ['supTerreno', 'sup_terreno_m2'],
  ['aEstrenar', 'a_estrenar'],
  ['antiguedad', 'antiguedad_anios'],
  ['disposicion', 'disposicion'],
  ['orientacion', 'orientacion'],
  ['conservacion', 'estado_conservacion'],
  ['expensas', 'expensas_ordinarias'],
  ['expensasExtra', 'expensas_extraordinarias'],
  ['monedaExpensas', 'moneda_expensas'],
  ['captadorId', 'captador_id'],
  ['responsableId', 'responsable_id'],
  ['destacada', 'destacada'],
  ['videoUrl', 'video_url'],
  ['tour360Url', 'tour360_url'],
];
const NUMERICOS = new Set<keyof DatosPropiedad>(['supTotal', 'supCubierta', 'supSemicubierta', 'supTerreno', 'expensas', 'expensasExtra']);
const BOOLEANOS = new Set<keyof DatosPropiedad>(['aEstrenar', 'destacada']);
const valor = (d: DatosPropiedad, k: keyof DatosPropiedad) => (BOOLEANOS.has(k) ? (d[k] ? 1 : 0) : d[k]);

export interface Coordenadas {
  lat: number;
  lon: number;
  latPublica: number;
  lonPublica: number;
  confirmadas: boolean;
}

export async function crear(ex: Ejecutor, d: DatosPropiedad, x: Coordenadas & { sucursalId: number; creadoPor: number | null; origen?: 'backoffice' | 'importacion' | 'portal_propietario' }): Promise<number> {
  const cols = CAMPOS.map(([, c]) => c);
  const r = await ejecutar(
    ex,
    `INSERT INTO propiedades (codigo, ${cols.join(', ')}, coordenadas, coordenadas_publicas, coordenadas_confirmadas, sucursal_id, creado_por, origen)
     VALUES (?, ${cols.map(() => '?').join(', ')}, ST_GeomFromText(?, 4326), ST_GeomFromText(?, 4326), ?, ?, ?, ?)`,
    // Código provisorio único: se reemplaza enseguida por el definitivo, que sale del id.
    [`tmp-${process.hrtime.bigint().toString(36)}`, ...CAMPOS.map(([k]) => valor(d, k)), punto(x.lat, x.lon), punto(x.latPublica, x.lonPublica), x.confirmadas ? 1 : 0, x.sucursalId, x.creadoPor, x.origen ?? 'backoffice'],
  );
  return r.insertId;
}

export async function fijarCodigo(ex: Ejecutor, id: number, codigo: string): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedades SET codigo = ? WHERE id = ?', [codigo, id]);
}

export async function editar(ex: Ejecutor, id: number, d: DatosPropiedad): Promise<void> {
  await ejecutar(ex, `UPDATE propiedades SET ${CAMPOS.map(([, c]) => `${c} = ?`).join(', ')} WHERE id = ?`, [...CAMPOS.map(([k]) => valor(d, k)), id]);
}

export async function fijarCoordenadas(ex: Ejecutor, id: number, c: Coordenadas): Promise<void> {
  await ejecutar(
    ex,
    'UPDATE propiedades SET coordenadas = ST_GeomFromText(?, 4326), coordenadas_publicas = ST_GeomFromText(?, 4326), coordenadas_confirmadas = ? WHERE id = ?',
    [punto(c.lat, c.lon), punto(c.latPublica, c.lonPublica), c.confirmadas ? 1 : 0, id],
  );
}

// ── Operaciones y amenities ───────────────────────────────────────────────────

interface FilaOperacion {
  id: number;
  propiedad_id: number;
  operacion: Operacion;
  precio: string | null;
  moneda: Moneda;
  precio_visible: number;
  periodo_precio: Periodo;
  publicada: number;
  condiciones: string | null;
}
const aOperacion = (o: FilaOperacion): OperacionPropiedad & { id: number } => ({
  id: o.id,
  operacion: o.operacion,
  precio: n(o.precio),
  moneda: o.moneda,
  precioVisible: b(o.precio_visible),
  periodo: o.periodo_precio,
  publicada: b(o.publicada),
  condiciones: o.condiciones,
});

export async function operaciones(ex: Ejecutor, propiedadIds: number[]): Promise<Map<number, (OperacionPropiedad & { id: number })[]>> {
  const m = new Map<number, (OperacionPropiedad & { id: number })[]>();
  if (!propiedadIds.length) return m;
  const r = await filas<FilaOperacion>(
    ex,
    `SELECT * FROM propiedad_operaciones WHERE propiedad_id IN (${propiedadIds.map(() => '?').join(', ')}) ORDER BY FIELD(operacion, 'venta', 'alquiler', 'alquiler_temporario')`,
    propiedadIds,
  );
  for (const o of r) m.set(o.propiedad_id, [...(m.get(o.propiedad_id) ?? []), aOperacion(o)]);
  return m;
}

export async function guardarOperacion(ex: Ejecutor, propiedadId: number, o: OperacionPropiedad): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO propiedad_operaciones (propiedad_id, operacion, precio, moneda, precio_visible, periodo_precio, publicada, condiciones)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), precio = VALUES(precio), moneda = VALUES(moneda), precio_visible = VALUES(precio_visible),
       periodo_precio = VALUES(periodo_precio), publicada = VALUES(publicada), condiciones = VALUES(condiciones)`,
    [propiedadId, o.operacion, o.precio, o.moneda, o.precioVisible ? 1 : 0, o.periodo, o.publicada ? 1 : 0, o.condiciones],
  );
  return Number(r.insertId);
}

/** Quita una operación que ya no se ofrece (con su historial de precios; el cambio queda en la auditoría). */
export async function quitarOperacion(ex: Ejecutor, operacionId: number): Promise<void> {
  await ejecutar(ex, 'DELETE FROM propiedad_precios_historial WHERE operacion_id = ?', [operacionId]);
  await ejecutar(ex, 'DELETE FROM propiedad_operaciones WHERE id = ?', [operacionId]);
}

export async function registrarPrecio(
  ex: Ejecutor,
  d: { operacionId: number; anterior: number | null; nuevo: number | null; monedaAnterior: Moneda | null; monedaNueva: Moneda; usuarioId: number | null },
): Promise<void> {
  await ejecutar(ex, 'INSERT INTO propiedad_precios_historial (operacion_id, precio_anterior, precio_nuevo, moneda_anterior, moneda_nueva, usuario_id) VALUES (?, ?, ?, ?, ?, ?)', [
    d.operacionId,
    d.anterior,
    d.nuevo,
    d.monedaAnterior,
    d.monedaNueva,
    d.usuarioId,
  ]);
}

export async function amenitiesDe(ex: Ejecutor, propiedadId: number): Promise<number[]> {
  return (await filas<{ amenity_id: number }>(ex, 'SELECT amenity_id FROM propiedad_amenities WHERE propiedad_id = ? ORDER BY amenity_id', [propiedadId])).map((x) => x.amenity_id);
}

export async function fijarAmenities(ex: Ejecutor, propiedadId: number, ids: number[]): Promise<void> {
  await ejecutar(ex, 'DELETE FROM propiedad_amenities WHERE propiedad_id = ?', [propiedadId]);
  if (ids.length) await ejecutar(ex, `INSERT INTO propiedad_amenities (propiedad_id, amenity_id) VALUES ${ids.map(() => '(?, ?)').join(', ')}`, ids.flatMap((a) => [propiedadId, a]));
}

/** Ids que existen y están activos (los inactivos que ya tenía la propiedad se conservan). */
export async function amenitiesValidos(ex: Ejecutor, ids: number[], yaTenia: number[]): Promise<number[]> {
  if (!ids.length) return [];
  const r = await filas<{ id: number; activo: number }>(ex, `SELECT id, activo FROM amenities WHERE id IN (${ids.map(() => '?').join(', ')})`, ids);
  return r.filter((x) => b(x.activo) || yaTenia.includes(x.id)).map((x) => x.id);
}

// ── Lectura ───────────────────────────────────────────────────────────────────

interface FilaDetalle {
  id: number;
  codigo: string;
  estado: EstadoPropiedad;
  origen: Propiedad['origen'];
  tipo_propiedad_id: number;
  tipo: string;
  ubicacion_id: number;
  ubicacion: string;
  sucursal_id: number;
  lat: number;
  lon: number;
  coordenadas_confirmadas: number;
  captador: string | null;
  responsable: string | null;
  creado_en: string;
  actualizado_en: string;
  publicada_en: string | null;
  [k: string]: unknown;
}

const ISO = (c: string) => `DATE_FORMAT(${c}, '%Y-%m-%dT%H:%i:%s.%fZ')`;

export async function porId(ex: Ejecutor, id: number, bloquear = false): Promise<Propiedad | null> {
  const x = await fila<FilaDetalle>(
    ex,
    `SELECT p.*, t.nombre AS tipo, u.ruta AS ubicacion, ST_Latitude(p.coordenadas) AS lat, ST_Longitude(p.coordenadas) AS lon,
            c.nombre AS captador, r.nombre AS responsable,
            ${ISO('p.creado_en')} AS creado_en, ${ISO('p.actualizado_en')} AS actualizado_en, ${ISO('p.publicada_en')} AS publicada_en
       FROM propiedades p
       JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id
       JOIN ubicaciones u ON u.id = p.ubicacion_id
       LEFT JOIN usuarios c ON c.id = p.captador_id
       LEFT JOIN usuarios r ON r.id = p.responsable_id
      WHERE p.id = ? AND p.eliminado_en IS NULL${bloquear ? ' FOR UPDATE OF p' : ''}`,
    [id],
  );
  if (!x) return null;
  const datos = Object.fromEntries(
    CAMPOS.map(([k, c]) => [k, BOOLEANOS.has(k) ? b(x[c]) : NUMERICOS.has(k) ? n(x[c]) : (x[c] ?? null)]),
  ) as unknown as Omit<DatosPropiedad, 'operaciones' | 'amenities'>;
  const [ops, amen] = await Promise.all([operaciones(ex, [id]), amenitiesDe(ex, id)]);
  return {
    ...datos,
    operaciones: (ops.get(id) ?? []).map(({ id: _i, ...o }) => o),
    amenities: amen,
    id: x.id,
    codigo: x.codigo,
    estado: x.estado,
    origen: x.origen,
    tipo: x.tipo,
    ubicacion: x.ubicacion,
    sucursalId: x.sucursal_id,
    lat: Number(x.lat),
    lon: Number(x.lon),
    coordenadasConfirmadas: b(x.coordenadas_confirmadas),
    captador: x.captador,
    responsable: x.responsable,
    creadoEn: x.creado_en,
    actualizadoEn: x.actualizado_en,
    publicadaEn: x.publicada_en,
  };
}

/** Para controlar el alcance sin leer toda la ficha. */
export async function duenos(ex: Ejecutor, id: number): Promise<{ captadorId: number | null; responsableId: number | null; creadoPor: number | null; sucursalId: number } | null> {
  const r = await fila<{ captador_id: number | null; responsable_id: number | null; creado_por: number | null; sucursal_id: number }>(
    ex,
    'SELECT captador_id, responsable_id, creado_por, sucursal_id FROM propiedades WHERE id = ? AND eliminado_en IS NULL',
    [id],
  );
  return r && { captadorId: r.captador_id, responsableId: r.responsable_id, creadoPor: r.creado_por, sucursalId: r.sucursal_id };
}

export async function listar(ex: Ejecutor, f: FiltrosPropiedades, alcance: Alcance): Promise<{ filas: FilaPropiedad[]; total: number }> {
  const a = condicionAlcance(alcance);
  const where = ['p.eliminado_en IS NULL', a.sql];
  const params: unknown[] = [...a.params];
  if (f.estado) {
    where.push('p.estado = ?');
    params.push(f.estado);
  } else {
    // Las dadas de baja no aparecen salvo que se pidan.
    where.push("p.estado <> 'baja'");
  }
  if (f.operacion) {
    where.push('EXISTS (SELECT 1 FROM propiedad_operaciones o WHERE o.propiedad_id = p.id AND o.operacion = ?)');
    params.push(f.operacion);
  }
  if (f.agente) {
    where.push('(p.captador_id = ? OR p.responsable_id = ?)');
    params.push(f.agente, f.agente);
  }
  if (f.q) {
    const t = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push("(p.codigo LIKE ? OR p.titulo LIKE ? OR CONCAT_WS(' ', p.calle, p.altura) LIKE ? OR u.ruta LIKE ?)");
    params.push(t, t, t, t);
  }
  const desde = `FROM propiedades p JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id JOIN ubicaciones u ON u.id = p.ubicacion_id
                 LEFT JOIN usuarios c ON c.id = p.captador_id WHERE ${where.join(' AND ')}`;
  const pagina = Math.max(1, f.pagina ?? 1);
  const [total, r] = await Promise.all([
    fila<{ n: number }>(ex, `SELECT COUNT(*) AS n ${desde}`, params),
    filas<{
      id: number;
      codigo: string;
      estado: EstadoPropiedad;
      tipo: string;
      titulo: string | null;
      ruta: string;
      calle: string | null;
      altura: string | null;
      piso: string | null;
      depto: string | null;
      ambientes: number | null;
      captador: string | null;
      actualizado_en: string;
    }>(
      ex,
      `SELECT p.id, p.codigo, p.estado, t.nombre AS tipo, p.titulo, u.ruta, p.calle, p.altura, p.piso, p.depto, p.ambientes, c.nombre AS captador,
              ${ISO('p.actualizado_en')} AS actualizado_en
       ${desde} ORDER BY p.actualizado_en DESC, p.id DESC LIMIT ${POR_PAGINA} OFFSET ${(pagina - 1) * POR_PAGINA}`,
      params,
    ),
  ]);
  const ops = await operaciones(
    ex,
    r.map((x) => x.id),
  );
  return {
    total: Number(total?.n ?? 0),
    filas: r.map((x) => ({
      id: x.id,
      codigo: x.codigo,
      estado: x.estado,
      tipo: x.tipo,
      titulo: x.titulo ?? tituloPorDefecto({ tipo: x.tipo, ambientes: x.ambientes, ubicacion: x.ruta }),
      ubicacion: x.ruta,
      direccion: x.calle ? [x.calle, x.altura].filter(Boolean).join(' ') + (x.piso || x.depto ? `, ${[x.piso && `piso ${x.piso}`, x.depto].filter(Boolean).join(' ')}` : '') : null,
      operaciones: (ops.get(x.id) ?? []).map((o) => ({ operacion: o.operacion, precio: o.precio, moneda: o.moneda, periodo: o.periodo, precioVisible: o.precioVisible })),
      captador: x.captador,
      actualizadoEn: x.actualizado_en,
    })),
  };
}

// ── Estados ───────────────────────────────────────────────────────────────────

export async function cambiarEstado(ex: Ejecutor, id: number, estado: EstadoPropiedad, primeraPublicacion: boolean): Promise<void> {
  await ejecutar(ex, `UPDATE propiedades SET estado = ?${primeraPublicacion ? ', publicada_en = COALESCE(publicada_en, UTC_TIMESTAMP(3))' : ''} WHERE id = ?`, [estado, id]);
}

export async function registrarEstado(
  ex: Ejecutor,
  d: { propiedadId: number; anterior: EstadoPropiedad | null; nuevo: EstadoPropiedad; motivoId: number | null; comentario: string | null; usuarioId: number | null },
): Promise<void> {
  await ejecutar(ex, 'INSERT INTO propiedad_estados_historial (propiedad_id, estado_anterior, estado_nuevo, motivo_id, comentario, usuario_id) VALUES (?, ?, ?, ?, ?, ?)', [
    d.propiedadId,
    d.anterior,
    d.nuevo,
    d.motivoId,
    d.comentario,
    d.usuarioId,
  ]);
}

export async function historialEstados(ex: Ejecutor, id: number): Promise<CambioEstado[]> {
  const r = await filas<{ id: number; estado_anterior: EstadoPropiedad | null; estado_nuevo: EstadoPropiedad; motivo: string | null; comentario: string | null; usuario: string | null; fecha: string }>(
    ex,
    `SELECT h.id, h.estado_anterior, h.estado_nuevo, m.nombre AS motivo, h.comentario, u.nombre AS usuario, ${ISO('h.creado_en')} AS fecha
       FROM propiedad_estados_historial h LEFT JOIN motivos m ON m.id = h.motivo_id LEFT JOIN usuarios u ON u.id = h.usuario_id
      WHERE h.propiedad_id = ? ORDER BY h.id DESC LIMIT 100`,
    [id],
  );
  return r.map((x) => ({ id: x.id, anterior: x.estado_anterior, nuevo: x.estado_nuevo, motivo: x.motivo, comentario: x.comentario, usuario: x.usuario, fecha: x.fecha }));
}

export async function historialPrecios(ex: Ejecutor, id: number): Promise<CambioPrecio[]> {
  const r = await filas<{ id: number; operacion: Operacion; precio_anterior: string | null; precio_nuevo: string | null; moneda_anterior: Moneda | null; moneda_nueva: Moneda; usuario: string | null; fecha: string }>(
    ex,
    `SELECT h.id, o.operacion, h.precio_anterior, h.precio_nuevo, h.moneda_anterior, h.moneda_nueva, u.nombre AS usuario, ${ISO('h.creado_en')} AS fecha
       FROM propiedad_precios_historial h JOIN propiedad_operaciones o ON o.id = h.operacion_id LEFT JOIN usuarios u ON u.id = h.usuario_id
      WHERE o.propiedad_id = ? ORDER BY h.id DESC LIMIT 100`,
    [id],
  );
  return r.map((x) => ({
    id: x.id,
    operacion: x.operacion,
    anterior: n(x.precio_anterior),
    nuevo: n(x.precio_nuevo),
    monedaAnterior: x.moneda_anterior,
    monedaNueva: x.moneda_nueva,
    usuario: x.usuario,
    fecha: x.fecha,
  }));
}

// ── Auxiliares ────────────────────────────────────────────────────────────────

export async function tipoActivo(ex: Ejecutor, id: number, salvo?: number): Promise<{ nombre: string } | null> {
  return fila<{ nombre: string }>(ex, 'SELECT nombre FROM tipos_propiedad WHERE id = ? AND (activo = 1 OR id = ?)', [id, salvo ?? 0]);
}

export async function ubicacionParaPropiedad(ex: Ejecutor, id: number): Promise<{ tipo: string; activa: boolean; lat: number | null; lon: number | null } | null> {
  const r = await fila<{ tipo: string; activa: number; lat: number | null; lon: number | null }>(
    ex,
    'SELECT tipo, activa, ST_Latitude(centro) AS lat, ST_Longitude(centro) AS lon FROM ubicaciones WHERE id = ?',
    [id],
  );
  return r && { tipo: r.tipo, activa: b(r.activa), lat: n(r.lat), lon: n(r.lon) };
}

/** El primer ancestro (o ella misma) con centro conocido: algunas localidades de Georef no lo traen. */
export async function centroDe(ex: Ejecutor, ubicacionId: number): Promise<{ lat: number; lon: number } | null> {
  let id: number | null = ubicacionId;
  for (let i = 0; id && i < 6; i++) {
    const r: { padre_id: number | null; lat: number | null; lon: number | null } | null = await fila(
      ex,
      'SELECT padre_id, ST_Latitude(centro) AS lat, ST_Longitude(centro) AS lon FROM ubicaciones WHERE id = ?',
      [id],
    );
    if (!r) return null;
    if (r.lat !== null && r.lon !== null) return { lat: Number(r.lat), lon: Number(r.lon) };
    id = r.padre_id;
  }
  return null;
}

export async function motivoDeBaja(ex: Ejecutor, id: number): Promise<{ nombre: string } | null> {
  return fila<{ nombre: string }>(ex, "SELECT nombre FROM motivos WHERE id = ? AND tipo = 'baja_propiedad' AND activo = 1", [id]);
}

export async function sucursalDe(ex: Ejecutor, usuarioId: number): Promise<number> {
  return Number((await fila<{ s: number }>(ex, 'SELECT sucursal_id AS s FROM usuarios WHERE id = ?', [usuarioId]))?.s ?? 1);
}

/** Personas del equipo que pueden figurar como captador o responsable (activas, con algún permiso de propiedades). */
export async function agentes(ex: Ejecutor): Promise<{ id: number; nombre: string }[]> {
  return filas<{ id: number; nombre: string }>(
    ex,
    `SELECT DISTINCT u.id, u.nombre FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN rol_permisos rp ON rp.rol_id = ur.rol_id
      WHERE u.activo = 1 AND u.es_soporte = 0 AND rp.permiso_clave IN ('propiedades.crear', 'propiedades.editar') ORDER BY u.nombre`,
  );
}

export async function esAgente(ex: Ejecutor, id: number): Promise<boolean> {
  return (await agentes(ex)).some((a) => a.id === id);
}

/** Titulares de una propiedad copiados a otra (al duplicarla). */
export async function copiarTitulares(ex: Ejecutor, desde: number, hacia: number): Promise<void> {
  await ejecutar(ex, 'INSERT INTO propiedad_titulares (propiedad_id, persona_id, porcentaje, principal) SELECT ?, persona_id, porcentaje, principal FROM propiedad_titulares WHERE propiedad_id = ?', [hacia, desde]);
}

export async function fijarResponsable(ex: Ejecutor, id: number, responsableId: number | null): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedades SET responsable_id = ? WHERE id = ?', [responsableId, id]);
}

/** Código de cada propiedad (para informar el resultado de una acción masiva). */
export async function codigos(ex: Ejecutor, ids: number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map();
  const r = await filas<{ id: number; codigo: string }>(ex, `SELECT id, codigo FROM propiedades WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
  return new Map(r.map((x) => [x.id, x.codigo]));
}
