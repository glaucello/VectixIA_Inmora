import 'server-only';
import { ESTADOS_PORTAL, MAX_PUNTOS_MAPA, POR_PAGINA_PORTAL, slugFicha, type EstadoPortal, type FichaPortal, type FiltrosPortal, type FotoPublica, type OperacionPublica, type TarjetaPortal } from '@/dominio/portal-busqueda';
import { precioTexto, tituloPorDefecto, type Moneda, type Operacion, type Periodo, type UbicacionPublica } from '@/dominio/propiedades';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const ISO = (c: string) => `DATE_FORMAT(${c}, '%Y-%m-%dT%H:%i:%s.%fZ')`;
const ESTADOS_SQL = ESTADOS_PORTAL.map((e) => `'${e}'`).join(', ');
const ORDEN_OPERACION = "FIELD(o.operacion, 'venta', 'alquiler', 'alquiler_temporario')";

/**
 * Condiciones de la búsqueda pública. Siempre: no borrada, en un estado visible y con al menos una
 * operación publicada (que cumpla los filtros de operación y precio, si los hay).
 */
function condiciones(f: FiltrosPortal): { where: string; params: unknown[]; opWhere: string; opParams: unknown[] } {
  const where = ['p.eliminado_en IS NULL', `p.estado IN (${ESTADOS_SQL})`];
  const params: unknown[] = [];
  // La operación que "cuenta" para el filtro, el precio que se ordena y el que se muestra primero.
  const op = ['o.propiedad_id = p.id', 'o.publicada = 1'];
  const opParams: unknown[] = [];
  if (f.operacion) {
    op.push('o.operacion = ?');
    opParams.push(f.operacion);
  }
  if (f.precioMin !== undefined || f.precioMax !== undefined) {
    // El precio se filtra en la moneda elegida; las publicadas "a consultar" no entran.
    op.push('o.moneda = ?', 'o.precio IS NOT NULL', 'o.precio_visible = 1');
    opParams.push(f.moneda ?? (f.operacion && f.operacion !== 'venta' ? 'ARS' : 'USD'));
    if (f.precioMin !== undefined) {
      op.push('o.precio >= ?');
      opParams.push(f.precioMin);
    }
    if (f.precioMax !== undefined) {
      op.push('o.precio <= ?');
      opParams.push(f.precioMax);
    }
  } else if (f.moneda) {
    op.push('o.moneda = ?');
    opParams.push(f.moneda);
  }
  const opWhere = op.join(' AND ');
  where.push(`EXISTS (SELECT 1 FROM propiedad_operaciones o WHERE ${opWhere})`);
  params.push(...opParams);

  if (f.tipo) {
    where.push('t.slug = ?');
    params.push(f.tipo);
  }
  if (f.ubicacion) {
    // La ubicación elegida y todo lo que cuelga de ella (partido → localidades → barrios).
    where.push(`p.ubicacion_id IN (WITH RECURSIVE d AS (SELECT id FROM ubicaciones WHERE id = ? UNION ALL SELECT h.id FROM ubicaciones h JOIN d ON h.padre_id = d.id) SELECT id FROM d)`);
    params.push(f.ubicacion);
  }
  for (const [campo, col] of [
    ['ambientes', 'p.ambientes'],
    ['dormitorios', 'p.dormitorios'],
    ['banos', 'p.banos'],
  ] as const) {
    if (f[campo] !== undefined) {
      where.push(`${col} >= ?`);
      params.push(f[campo]);
    }
  }
  const sup = 'COALESCE(p.sup_cubierta_m2, p.sup_total_m2)';
  if (f.supMin !== undefined) {
    where.push(`${sup} >= ?`);
    params.push(f.supMin);
  }
  if (f.supMax !== undefined) {
    where.push(`${sup} <= ?`);
    params.push(f.supMax);
  }
  if (f.expensasMax !== undefined) {
    // Sin expensas cargadas (casas, lotes) también entra: no hay nada que pagar o no se informó.
    where.push('(p.expensas_ordinarias IS NULL OR p.expensas_ordinarias <= ?)');
    params.push(f.expensasMax);
  }
  if (f.amenities?.length) {
    where.push(
      `p.id IN (SELECT pa.propiedad_id FROM propiedad_amenities pa JOIN amenities a ON a.id = pa.amenity_id
                 WHERE a.activo = 1 AND a.clave IN (${f.amenities.map(() => '?').join(', ')})
                 GROUP BY pa.propiedad_id HAVING COUNT(DISTINCT a.id) = ?)`,
    );
    params.push(...f.amenities, f.amenities.length);
  }
  if (f.destacadas) where.push('p.destacada = 1');
  if (f.zona) {
    // MySQL con SRID 4326 usa el orden latitud-longitud en el WKT (igual que el resto del sistema).
    const z = f.zona;
    where.push("MBRContains(ST_GeomFromText(?, 4326), p.coordenadas_publicas) AND p.ubicacion_publica <> 'oculta'");
    params.push(`POLYGON((${z.sur} ${z.oeste}, ${z.norte} ${z.oeste}, ${z.norte} ${z.este}, ${z.sur} ${z.este}, ${z.sur} ${z.oeste}))`);
  }
  return { where: where.join(' AND '), params, opWhere, opParams };
}

const DESDE = `FROM propiedades p JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id JOIN ubicaciones u ON u.id = p.ubicacion_id`;

interface FilaTarjeta {
  id: number;
  codigo: string;
  titulo: string | null;
  tipo: string;
  ruta: string;
  estado: EstadoPortal;
  destacada: number;
  ambientes: number | null;
  dormitorios: number | null;
  banos: number | null;
  cocheras: number | null;
  sup_cubierta_m2: string | null;
  sup_total_m2: string | null;
}
const COLS_TARJETA = `p.id, p.codigo, p.titulo, t.nombre AS tipo, u.ruta, p.estado, p.destacada, p.ambientes, p.dormitorios, p.banos, p.cocheras, p.sup_cubierta_m2, p.sup_total_m2`;

interface FilaOp {
  propiedad_id: number;
  operacion: Operacion;
  precio: string | null;
  moneda: Moneda;
  precio_visible: number;
  periodo_precio: Periodo;
  condiciones: string | null;
}
const aOp = (o: FilaOp): OperacionPublica & { condiciones: string | null } => ({
  operacion: o.operacion,
  precio: o.precio_visible === 1 ? n(o.precio) : null,
  moneda: o.moneda,
  periodo: o.periodo_precio,
  precioVisible: o.precio_visible === 1,
  condiciones: o.condiciones,
});

/** Operaciones publicadas de varias propiedades (el precio oculto no sale de la base). */
async function operacionesPublicadas(ex: Ejecutor, ids: number[]): Promise<Map<number, (OperacionPublica & { condiciones: string | null })[]>> {
  const m = new Map<number, (OperacionPublica & { condiciones: string | null })[]>();
  if (!ids.length) return m;
  const r = await filas<FilaOp>(
    ex,
    `SELECT o.propiedad_id, o.operacion, o.precio, o.moneda, o.precio_visible, o.periodo_precio, o.condiciones
       FROM propiedad_operaciones o WHERE o.publicada = 1 AND o.propiedad_id IN (${ids.map(() => '?').join(', ')}) ORDER BY ${ORDEN_OPERACION}`,
    ids,
  );
  for (const o of r) m.set(o.propiedad_id, [...(m.get(o.propiedad_id) ?? []), aOp(o)]);
  return m;
}

/** Portada (o la primera foto) y cantidad de fotos de varias propiedades. */
async function portadas(ex: Ejecutor, ids: number[]): Promise<Map<number, { foto: FotoPublica; fotos: number }>> {
  const m = new Map<number, { foto: FotoPublica; fotos: number }>();
  if (!ids.length) return m;
  const r = await filas<{ propiedad_id: number; id: number; ancho: number | null; alto: number | null; texto_alternativo: string | null; fotos: number }>(
    ex,
    `SELECT x.propiedad_id, x.id, x.ancho, x.alto, x.texto_alternativo, x.fotos FROM (
       SELECT m.propiedad_id, m.id, m.ancho, m.alto, m.texto_alternativo,
              ROW_NUMBER() OVER (PARTITION BY m.propiedad_id ORDER BY m.portada DESC, m.orden, m.id) AS fila,
              COUNT(*) OVER (PARTITION BY m.propiedad_id) AS fotos
         FROM propiedad_medios m WHERE m.tipo = 'foto' AND m.estado = 'lista' AND m.propiedad_id IN (${ids.map(() => '?').join(', ')})
     ) x WHERE x.fila = 1`,
    ids,
  );
  for (const x of r) m.set(x.propiedad_id, { foto: { id: x.id, ancho: x.ancho, alto: x.alto, alt: x.texto_alternativo }, fotos: Number(x.fotos) });
  return m;
}

async function aTarjetas(ex: Ejecutor, r: FilaTarjeta[]): Promise<TarjetaPortal[]> {
  const ids = r.map((x) => x.id);
  const [ops, fotos] = await Promise.all([operacionesPublicadas(ex, ids), portadas(ex, ids)]);
  return r.map((x) => {
    const titulo = x.titulo ?? tituloPorDefecto({ tipo: x.tipo, ambientes: x.ambientes, ubicacion: x.ruta });
    const f = fotos.get(x.id);
    return {
      id: x.id,
      codigo: x.codigo,
      slug: slugFicha(x.codigo, titulo),
      titulo,
      tipo: x.tipo,
      ubicacion: x.ruta,
      estado: x.estado,
      destacada: x.destacada === 1,
      operaciones: (ops.get(x.id) ?? []).map(({ condiciones: _c, ...o }) => o),
      ambientes: x.ambientes,
      dormitorios: x.dormitorios,
      banos: x.banos,
      cocheras: x.cocheras,
      supCubierta: n(x.sup_cubierta_m2),
      supTotal: n(x.sup_total_m2),
      foto: f?.foto ?? null,
      fotos: f?.fotos ?? 0,
    };
  });
}

export async function buscar(ex: Ejecutor, f: FiltrosPortal): Promise<{ filas: TarjetaPortal[]; total: number }> {
  const c = condiciones(f);
  const pagina = Math.max(1, Math.min(500, f.pagina ?? 1));
  // Precio para ordenar: el de la operación que cumple el filtro (la de más arriba si hay varias).
  const precio = `(SELECT o.precio FROM propiedad_operaciones o WHERE ${c.opWhere} AND o.precio_visible = 1 ORDER BY ${ORDEN_OPERACION} LIMIT 1)`;
  const orden =
    f.orden === 'precio_asc'
      ? `${precio} IS NULL, ${precio} ASC, p.id DESC`
      : f.orden === 'precio_desc'
        ? `${precio} IS NULL, ${precio} DESC, p.id DESC`
        : 'p.destacada DESC, COALESCE(p.publicada_en, p.creado_en) DESC, p.id DESC';
  const ordenParams = f.orden === 'precio_asc' || f.orden === 'precio_desc' ? [...c.opParams, ...c.opParams] : [];
  const [total, r] = await Promise.all([
    fila<{ n: number }>(ex, `SELECT COUNT(*) AS n ${DESDE} WHERE ${c.where}`, c.params),
    filas<FilaTarjeta>(
      ex,
      `SELECT ${COLS_TARJETA} ${DESDE} WHERE ${c.where} ORDER BY ${orden} LIMIT ${POR_PAGINA_PORTAL} OFFSET ${(pagina - 1) * POR_PAGINA_PORTAL}`,
      [...c.params, ...ordenParams],
    ),
  ]);
  return { total: Number(total?.n ?? 0), filas: await aTarjetas(ex, r) };
}

/** Tarjetas de las propiedades pedidas que siguen publicadas (selección enviada a un interesado). */
export async function tarjetasPorId(ex: Ejecutor, ids: number[]): Promise<TarjetaPortal[]> {
  if (!ids.length) return [];
  const c = condiciones({});
  const r = await filas<FilaTarjeta>(ex, `SELECT ${COLS_TARJETA} ${DESDE} WHERE ${c.where} AND p.id IN (${ids.map(() => '?').join(',')})`, [...c.params, ...ids]);
  const porId = new Map((await aTarjetas(ex, r)).map((t) => [t.id, t]));
  return ids.map((id) => porId.get(id)).filter((t): t is TarjetaPortal => !!t);
}

/** Puntos del mapa con los mismos filtros (sin paginar ni las de ubicación oculta). */
export async function puntos(
  ex: Ejecutor,
  f: FiltrosPortal,
): Promise<{ id: number; codigo: string; titulo: string; lat: number; lon: number; operacion: OperacionPublica | null; foto: number | null }[]> {
  const c = condiciones(f);
  const r = await filas<FilaTarjeta & { lat: number; lon: number }>(
    ex,
    `SELECT ${COLS_TARJETA}, ST_Latitude(p.coordenadas_publicas) AS lat, ST_Longitude(p.coordenadas_publicas) AS lon
       ${DESDE} WHERE ${c.where} AND p.ubicacion_publica <> 'oculta' ORDER BY p.id LIMIT ${MAX_PUNTOS_MAPA}`,
    c.params,
  );
  const ids = r.map((x) => x.id);
  const [ops, fotos] = await Promise.all([operacionesPublicadas(ex, ids), portadas(ex, ids)]);
  return r.map((x) => {
    const lista = ops.get(x.id) ?? [];
    const op = (f.operacion ? lista.find((o) => o.operacion === f.operacion) : lista[0]) ?? lista[0] ?? null;
    return {
      id: x.id,
      codigo: x.codigo,
      titulo: x.titulo ?? tituloPorDefecto({ tipo: x.tipo, ambientes: x.ambientes, ubicacion: x.ruta }),
      lat: Number(x.lat),
      lon: Number(x.lon),
      operacion: op && { operacion: op.operacion, precio: op.precio, moneda: op.moneda, periodo: op.periodo, precioVisible: op.precioVisible },
      foto: fotos.get(x.id)?.foto.id ?? null,
    };
  });
}

export const textoPrecio = (o: OperacionPublica | null) => (o ? precioTexto(o) : 'Consultar');

/** Ficha pública por código. null si no existe o no está publicada (para afuera, es lo mismo). */
export async function ficha(ex: Ejecutor, codigo: string): Promise<FichaPortal | null> {
  const x = await fila<
    FilaTarjeta & {
      ubicacion_id: number;
      descripcion: string | null;
      toilettes: number | null;
      sup_semicubierta_m2: string | null;
      sup_terreno_m2: string | null;
      a_estrenar: number;
      antiguedad_anios: number | null;
      disposicion: string | null;
      orientacion: string | null;
      estado_conservacion: string | null;
      expensas_ordinarias: string | null;
      expensas_extraordinarias: string | null;
      moneda_expensas: Moneda | null;
      video_url: string | null;
      tour360_url: string | null;
      ubicacion_publica: UbicacionPublica;
      lat: number;
      lon: number;
      publicada_en: string | null;
      actualizado_en: string;
    }
  >(
    ex,
    `SELECT ${COLS_TARJETA}, p.ubicacion_id, p.descripcion, p.toilettes, p.sup_semicubierta_m2, p.sup_terreno_m2, p.a_estrenar, p.antiguedad_anios,
            p.disposicion, p.orientacion, p.estado_conservacion, p.expensas_ordinarias, p.expensas_extraordinarias, p.moneda_expensas,
            p.video_url, p.tour360_url, p.ubicacion_publica,
            ST_Latitude(p.coordenadas_publicas) AS lat, ST_Longitude(p.coordenadas_publicas) AS lon,
            ${ISO('p.publicada_en')} AS publicada_en, ${ISO('p.actualizado_en')} AS actualizado_en
       ${DESDE}
      WHERE p.codigo = ? AND p.eliminado_en IS NULL AND p.estado IN (${ESTADOS_SQL})
        AND EXISTS (SELECT 1 FROM propiedad_operaciones o WHERE o.propiedad_id = p.id AND o.publicada = 1)`,
    [codigo],
  );
  if (!x) return null;
  const [[tarjeta], ops, amen, medios, migas] = await Promise.all([
    aTarjetas(ex, [x]),
    operacionesPublicadas(ex, [x.id]),
    filas<{ nombre: string; grupo: string }>(
      ex,
      `SELECT a.nombre, a.grupo FROM propiedad_amenities pa JOIN amenities a ON a.id = pa.amenity_id
        WHERE pa.propiedad_id = ? AND a.activo = 1 ORDER BY FIELD(a.grupo, 'unidad', 'edificio', 'legal', 'servicios'), a.orden, a.nombre`,
      [x.id],
    ),
    filas<{ id: number; tipo: 'foto' | 'plano'; ancho: number | null; alto: number | null; texto_alternativo: string | null }>(
      ex,
      `SELECT id, tipo, ancho, alto, texto_alternativo FROM propiedad_medios WHERE propiedad_id = ? AND estado = 'lista'
        ORDER BY tipo, portada DESC, orden, id`,
      [x.id],
    ),
    filas<{ id: number; nombre: string; nivel: number }>(
      ex,
      `WITH RECURSIVE c AS (SELECT id, padre_id, nombre, 0 AS nivel FROM ubicaciones WHERE id = ?
                            UNION ALL SELECT u.id, u.padre_id, u.nombre, c.nivel + 1 FROM ubicaciones u JOIN c ON u.id = c.padre_id WHERE c.nivel < 8)
       SELECT id, nombre, nivel FROM c ORDER BY nivel DESC`,
      [x.ubicacion_id],
    ),
  ]);
  return {
    ...tarjeta!,
    descripcion: x.descripcion,
    toilettes: x.toilettes,
    supSemicubierta: n(x.sup_semicubierta_m2),
    supTerreno: n(x.sup_terreno_m2),
    aEstrenar: x.a_estrenar === 1,
    antiguedad: x.antiguedad_anios,
    disposicion: x.disposicion,
    orientacion: x.orientacion,
    conservacion: x.estado_conservacion,
    expensas: n(x.expensas_ordinarias),
    expensasExtra: n(x.expensas_extraordinarias),
    monedaExpensas: x.moneda_expensas,
    operaciones: ops.get(x.id) ?? [],
    amenities: amen,
    medios: medios.map((m) => ({ id: m.id, tipo: m.tipo, ancho: m.ancho, alto: m.alto, alt: m.texto_alternativo })),
    videoUrl: x.video_url,
    tour360Url: x.tour360_url,
    ubicacionPublica: x.ubicacion_publica,
    punto: x.ubicacion_publica === 'oculta' ? null : { lat: Number(x.lat), lon: Number(x.lon) },
    migas: migas.map((m) => ({ id: m.id, nombre: m.nombre })),
    publicadaEn: x.publicada_en,
    actualizadaEn: x.actualizado_en,
  };
}

/** Para el sitemap: código, título y última modificación de todo lo publicado. */
export async function publicadas(ex: Ejecutor): Promise<{ codigo: string; titulo: string; actualizadaEn: string }[]> {
  const r = await filas<FilaTarjeta & { actualizado_en: string }>(
    ex,
    `SELECT ${COLS_TARJETA}, ${ISO('p.actualizado_en')} AS actualizado_en ${DESDE}
      WHERE p.eliminado_en IS NULL AND p.estado IN (${ESTADOS_SQL})
        AND EXISTS (SELECT 1 FROM propiedad_operaciones o WHERE o.propiedad_id = p.id AND o.publicada = 1)
      ORDER BY p.id LIMIT 50000`,
  );
  return r.map((x) => ({ codigo: x.codigo, titulo: x.titulo ?? tituloPorDefecto({ tipo: x.tipo, ambientes: x.ambientes, ubicacion: x.ruta }), actualizadaEn: x.actualizado_en }));
}

/** Tipos y amenities "de filtro" para armar el buscador. */
export async function opcionesFiltros(ex: Ejecutor): Promise<{ tipos: { slug: string; nombre: string }[]; amenities: { clave: string; nombre: string }[] }> {
  const [tipos, amenities] = await Promise.all([
    filas<{ slug: string; nombre: string }>(ex, 'SELECT slug, nombre FROM tipos_propiedad WHERE activo = 1 ORDER BY orden, nombre'),
    filas<{ clave: string; nombre: string }>(ex, 'SELECT clave, nombre FROM amenities WHERE activo = 1 AND es_filtro = 1 ORDER BY orden, nombre'),
  ]);
  return { tipos, amenities };
}

/** Nombre de una ubicación (para mostrar el filtro elegido). */
export async function nombreUbicacion(ex: Ejecutor, id: number): Promise<string | null> {
  return (await fila<{ ruta: string }>(ex, 'SELECT ruta FROM ubicaciones WHERE id = ? AND activa = 1', [id]))?.ruta ?? null;
}

/** Autocompletar del portal: ubicaciones activas con al menos una propiedad publicada adentro. */
export async function ubicacionesConOferta(ex: Ejecutor, q: string): Promise<{ id: number; ruta: string; tipo: string; cantidad: number }[]> {
  const patron = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  const r = await filas<{ id: number; ruta: string; tipo: string; cantidad: number }>(
    ex,
    `WITH RECURSIVE anc AS (
        SELECT p.id AS prop, u.id AS ubic, u.padre_id FROM propiedades p JOIN ubicaciones u ON u.id = p.ubicacion_id
         WHERE p.eliminado_en IS NULL AND p.estado IN (${ESTADOS_SQL})
           AND EXISTS (SELECT 1 FROM propiedad_operaciones o WHERE o.propiedad_id = p.id AND o.publicada = 1)
        UNION ALL
        SELECT anc.prop, u.id, u.padre_id FROM anc JOIN ubicaciones u ON u.id = anc.padre_id)
     SELECT u.id, u.ruta, u.tipo, COUNT(DISTINCT anc.prop) AS cantidad
       FROM anc JOIN ubicaciones u ON u.id = anc.ubic
      WHERE u.activa = 1 AND u.ruta LIKE ?
      GROUP BY u.id, u.ruta, u.tipo, u.nombre
      ORDER BY (u.nombre LIKE ?) DESC, FIELD(u.tipo, 'barrio', 'sub_barrio', 'localidad', 'partido', 'provincia'), CHAR_LENGTH(u.ruta), u.nombre
      LIMIT 8`,
    [`%${patron}%`, `${patron}%`],
  );
  return r.map((x) => ({ ...x, cantidad: Number(x.cantidad) }));
}

// ── Eventos del portal (sin datos personales) ─────────────────────────────────

export async function propiedadPublicadaId(ex: Ejecutor, id: number): Promise<boolean> {
  return (await fila(ex, `SELECT id FROM propiedades WHERE id = ? AND eliminado_en IS NULL AND estado IN (${ESTADOS_SQL})`, [id])) !== null;
}

/**
 * Un evento por visitante, propiedad, tipo y día: recargar la ficha no infla las vistas. Lectura
 * simple y después la inserción (sin INSERT … SELECT, que toma bloqueos de rango y choca cuando
 * llegan dos iguales a la vez); en ese caso raro puede quedar un duplicado, que para contar no importa.
 */
export async function registrarEvento(ex: Ejecutor, e: { tipo: string; propiedadId: number; visitante: string; origen: string | null; esBot: boolean }): Promise<boolean> {
  const ya = await fila(ex, 'SELECT id FROM eventos_portal WHERE propiedad_id = ? AND tipo = ? AND visitante = ? AND creado_en >= CURRENT_DATE() LIMIT 1', [e.propiedadId, e.tipo, e.visitante]);
  if (ya) return false;
  await ejecutar(ex, 'INSERT INTO eventos_portal (tipo, propiedad_id, visitante, origen, es_bot) VALUES (?, ?, ?, ?, ?)', [e.tipo, e.propiedadId, e.visitante, e.origen, e.esBot ? 1 : 0]);
  return true;
}

/** Datos de contacto de la inmobiliaria (configuracion_inmobiliaria, fila única). */
export async function contacto(ex: Ejecutor): Promise<{ telefono: string | null; whatsapp: string | null; email: string | null; textoLegal: string | null; domicilio: string | null }> {
  const r = await fila<{ telefono: string | null; whatsapp: string | null; email_contacto: string | null; texto_legal_pie: string | null; domicilio_legal: string | null }>(
    ex,
    'SELECT telefono, whatsapp, email_contacto, texto_legal_pie, domicilio_legal FROM configuracion_inmobiliaria WHERE id = 1',
  );
  return { telefono: r?.telefono ?? null, whatsapp: r?.whatsapp ?? null, email: r?.email_contacto ?? null, textoLegal: r?.texto_legal_pie ?? null, domicilio: r?.domicilio_legal ?? null };
}

/** Corredor matriculado que figura en los documentos (uno solo). */
export async function matriculadoPrincipal(ex: Ejecutor): Promise<{ nombre: string; matricula: string; colegio: string | null } | null> {
  return fila(ex, 'SELECT nombre, matricula, colegio FROM matriculados WHERE principal = 1 AND activo = 1 LIMIT 1');
}
