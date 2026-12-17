import 'server-only';
import type { PropiedadDueno, TipoDocumento, VisitaDueno } from '@/dominio/propietarios';
import type { Moneda, Operacion, Periodo } from '@/dominio/propiedades';

export type { PropiedadDueno, VisitaDueno };
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// Portal de propietarios. Todo pasa por propiedad_titulares: el dueño ve las propiedades de las que su
// persona es titular. Las visitas salen sin datos del interesado.

const ISO = (c: string) => `DATE_FORMAT(${c}, '%Y-%m-%dT%H:%i:%s.%fZ')`;


const SELECT = `SELECT p.id, p.codigo, p.titulo, t.nombre AS tipo, p.ambientes, u.ruta AS ubicacion, p.calle, p.altura, p.piso, p.depto,
       p.estado, p.origen, ${ISO('p.publicada_en')} AS publicadaEn, ${ISO('p.creado_en')} AS creadoEn,
       r.nombre AS respNombre, r.email AS respEmail, r.telefono AS respTelefono,
       (SELECT COUNT(*) FROM propiedad_medios m WHERE m.propiedad_id = p.id AND m.tipo = 'foto') AS fotos
  FROM propiedad_titulares pt
  JOIN propiedades p ON p.id = pt.propiedad_id AND p.eliminado_en IS NULL
  JOIN tipos_propiedad t ON t.id = p.tipo_propiedad_id
  JOIN ubicaciones u ON u.id = p.ubicacion_id
  LEFT JOIN usuarios r ON r.id = COALESCE(p.responsable_id, p.captador_id) AND r.activo = 1`;

type Fila = Omit<PropiedadDueno, 'responsable' | 'operaciones'> & { respNombre: string | null; respEmail: string | null; respTelefono: string | null };

async function armar(ex: Ejecutor, r: Fila[]): Promise<PropiedadDueno[]> {
  if (!r.length) return [];
  const ops = await filas<{ propiedad_id: number; operacion: Operacion; precio: string | null; moneda: Moneda; periodo: Periodo; precio_visible: number }>(
    ex,
    `SELECT propiedad_id, operacion, precio, moneda, periodo_precio AS periodo, precio_visible FROM propiedad_operaciones WHERE propiedad_id IN (${r.map(() => '?').join(',')}) ORDER BY id`,
    r.map((x) => x.id),
  );
  return r.map(({ respNombre, respEmail, respTelefono, ...x }) => ({
    ...x,
    fotos: Number(x.fotos),
    responsable: respNombre && respEmail ? { nombre: respNombre, email: respEmail, telefono: respTelefono } : null,
    operaciones: ops
      .filter((o) => o.propiedad_id === x.id)
      .map((o) => ({ operacion: o.operacion, precio: o.precio === null ? null : Number(o.precio), moneda: o.moneda, periodo: o.periodo, precioVisible: o.precio_visible === 1 })),
  }));
}

/** Las propiedades de las que la persona es titular, las más nuevas primero. */
export async function propiedadesDe(ex: Ejecutor, personaId: number): Promise<PropiedadDueno[]> {
  return armar(ex, await filas<Fila>(ex, `${SELECT} WHERE pt.persona_id = ? ORDER BY p.creado_en DESC`, [personaId]));
}

/** Una propiedad de la persona por su código, o null si no es titular. */
export async function propiedadDe(ex: Ejecutor, personaId: number, codigo: string): Promise<PropiedadDueno | null> {
  return (await armar(ex, await filas<Fila>(ex, `${SELECT} WHERE pt.persona_id = ? AND p.codigo = ?`, [personaId, codigo])))[0] ?? null;
}

export async function esTitular(ex: Ejecutor, personaId: number, propiedadId: number): Promise<boolean> {
  return (await fila(ex, 'SELECT 1 AS si FROM propiedad_titulares pt JOIN propiedades p ON p.id = pt.propiedad_id AND p.eliminado_en IS NULL WHERE pt.persona_id = ? AND pt.propiedad_id = ?', [personaId, propiedadId])) !== null;
}

export async function cantidadDe(ex: Ejecutor, personaId: number): Promise<number> {
  const r = await fila<{ n: number }>(ex, 'SELECT COUNT(*) AS n FROM propiedad_titulares pt JOIN propiedades p ON p.id = pt.propiedad_id AND p.eliminado_en IS NULL WHERE pt.persona_id = ?', [personaId]);
  return Number(r?.n ?? 0);
}


/** Visitas de los últimos 180 días y las que vienen. Solo fecha, estado y la devolución redactada para el dueño. */
export async function visitas(ex: Ejecutor, propiedadId: number): Promise<VisitaDueno[]> {
  return filas<VisitaDueno>(
    ex,
    `SELECT ${ISO('inicio')} AS inicio, estado, IF(estado = 'realizada' AND devolucion_visible = 1, NULLIF(TRIM(devolucion_propietario), ''), NULL) AS devolucion
       FROM visitas
      WHERE propiedad_id = ? AND inicio >= UTC_TIMESTAMP() - INTERVAL 180 DAY
      ORDER BY inicio DESC LIMIT 50`,
    [propiedadId],
  );
}

/** Otras propiedades cargadas con la misma dirección (para avisar al equipo de un posible duplicado). */
export async function direccionesEn(ex: Ejecutor, ubicacionId: number): Promise<{ codigo: string; calle: string | null; altura: string | null; piso: string | null; depto: string | null }[]> {
  return filas(ex, 'SELECT codigo, calle, altura, piso, depto FROM propiedades WHERE ubicacion_id = ? AND eliminado_en IS NULL AND calle IS NOT NULL LIMIT 2000', [ubicacionId]);
}

export async function vincularCuenta(ex: Ejecutor, propiedadId: number, cuentaId: number): Promise<void> {
  await ejecutar(ex, "UPDATE propiedades SET cuenta_portal_id = ?, origen = 'portal_propietario' WHERE id = ?", [cuentaId, propiedadId]);
}

export async function agregarTitular(ex: Ejecutor, propiedadId: number, personaId: number): Promise<void> {
  await ejecutar(ex, 'INSERT IGNORE INTO propiedad_titulares (propiedad_id, persona_id, porcentaje, principal) VALUES (?, ?, NULL, 1)', [propiedadId, personaId]);
}

/** Datos de una persona titular para invitarla: su correo y si ya tiene cuenta. */
export async function titularParaInvitar(
  ex: Ejecutor,
  propiedadId: number,
  personaId: number,
): Promise<{ nombre: string; apellido: string | null; email: string | null; cuentaId: number | null; cuentaActiva: boolean; cuentaEmail: string | null } | null> {
  const r = await fila<{ nombre: string; apellido: string | null; email: string | null; cuenta_id: number | null; activa: number | null; eliminado_en: string | null; cuenta_email: string | null }>(
    ex,
    `SELECT pe.nombre, pe.apellido, pe.email, c.id AS cuenta_id, c.activa, c.eliminado_en, c.email AS cuenta_email
       FROM propiedad_titulares pt JOIN personas pe ON pe.id = pt.persona_id
       LEFT JOIN cuentas_portal c ON c.persona_id = pe.id
      WHERE pt.propiedad_id = ? AND pt.persona_id = ?`,
    [propiedadId, personaId],
  );
  if (!r) return null;
  return { nombre: r.nombre, apellido: r.apellido, email: r.email, cuentaId: r.cuenta_id, cuentaActiva: r.activa === 1 && !r.eliminado_en, cuentaEmail: r.cuenta_email };
}

// ── Documentos ───────────────────────────────────────────────────────────────

export interface Documento {
  id: number;
  tipo: TipoDocumento;
  nombre: string;
  tamano: number;
  mime: string;
  creadoEn: string;
  /** Quién lo subió: el dueño desde el portal o alguien del equipo. */
  deDueno: boolean;
  cuentaId: number | null;
  archivo: string;
}

export async function documentos(ex: Ejecutor, propiedadId: number): Promise<Documento[]> {
  const r = await filas<Omit<Documento, 'deDueno'> & { deDueno: number }>(
    ex,
    `SELECT id, tipo, nombre, tamano_bytes AS tamano, mime, ${ISO('creado_en')} AS creadoEn, cuenta_id IS NOT NULL AS deDueno, cuenta_id AS cuentaId, archivo
       FROM propiedad_documentos WHERE propiedad_id = ? AND eliminado_en IS NULL ORDER BY creado_en DESC`,
    [propiedadId],
  );
  return r.map((d) => ({ ...d, deDueno: Number(d.deDueno) === 1, tamano: Number(d.tamano) }));
}

export async function contarDocumentos(ex: Ejecutor, propiedadId: number): Promise<number> {
  return Number((await fila<{ n: number }>(ex, 'SELECT COUNT(*) AS n FROM propiedad_documentos WHERE propiedad_id = ? AND eliminado_en IS NULL', [propiedadId]))?.n ?? 0);
}

export async function documento(ex: Ejecutor, propiedadId: number, id: number): Promise<Documento | null> {
  return (await documentos(ex, propiedadId)).find((d) => d.id === id) ?? null;
}

export async function crearDocumento(
  ex: Ejecutor,
  d: { propiedadId: number; tipo: TipoDocumento; nombre: string; archivo: string; tamano: number; mime: string; sha256: string; usuarioId: number | null; cuentaId: number | null },
): Promise<number> {
  return (
    await ejecutar(ex, 'INSERT INTO propiedad_documentos (propiedad_id, tipo, nombre, archivo, tamano_bytes, mime, sha256, subido_por, cuenta_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      d.propiedadId,
      d.tipo,
      d.nombre,
      d.archivo,
      d.tamano,
      d.mime,
      d.sha256,
      d.usuarioId,
      d.cuentaId,
    ])
  ).insertId;
}

export async function borrarDocumento(ex: Ejecutor, id: number): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedad_documentos SET eliminado_en = CURRENT_TIMESTAMP(3) WHERE id = ? AND eliminado_en IS NULL', [id]);
}

/** Propiedades que cargó la cuenta y todavía esperan revisión. */
export async function pendientesDe(ex: Ejecutor, cuentaId: number): Promise<number> {
  const r = await fila<{ n: number }>(
    ex,
    "SELECT COUNT(*) AS n FROM propiedades WHERE cuenta_portal_id = ? AND eliminado_en IS NULL AND estado IN ('borrador','pendiente_revision','pendiente_tasacion')",
    [cuentaId],
  );
  return Number(r?.n ?? 0);
}

/** El responsable de la captación queda como captador y responsable de la propiedad. */
export async function asignarEquipo(ex: Ejecutor, propiedadId: number, usuarioId: number, sucursalId: number): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedades SET captador_id = ?, responsable_id = ?, sucursal_id = ? WHERE id = ?', [usuarioId, usuarioId, sucursalId, propiedadId]);
}

/** Titulares con cuenta de propietario activa, para avisarles novedades de la propiedad. */
export async function cuentasPropietarias(
  ex: Ejecutor,
  propiedadId: number,
): Promise<{ cuentaId: number; personaId: number; email: string; nombre: string; codigo: string; propiedad: string }[]> {
  const r = await filas<{ cuenta_id: number; persona_id: number; email: string; nombre: string; codigo: string; calle: string | null; altura: string | null }>(
    ex,
    `SELECT c.id AS cuenta_id, c.persona_id, c.email, pe.nombre, p.codigo, p.calle, p.altura
       FROM propiedad_titulares pt
       JOIN propiedades p ON p.id = pt.propiedad_id
       JOIN cuentas_portal c ON c.persona_id = pt.persona_id AND c.es_propietario = 1 AND c.activa = 1 AND c.eliminado_en IS NULL AND c.email_verificado_en IS NOT NULL
       JOIN personas pe ON pe.id = pt.persona_id
      WHERE pt.propiedad_id = ?`,
    [propiedadId],
  );
  return r.map((x) => {
    const lugar = [x.calle, x.altura].filter(Boolean).join(' ');
    return { cuentaId: Number(x.cuenta_id), personaId: Number(x.persona_id), email: x.email, nombre: x.nombre, codigo: x.codigo, propiedad: lugar ? `la propiedad de ${lugar} (${x.codigo})` : `la propiedad ${x.codigo}` };
  });
}

/** Sucursal por defecto para lo que carga un dueño sin agente asignado. */
export async function sucursalDe(ex: Ejecutor, usuarioId: number | null): Promise<number> {
  const r = usuarioId ? await fila<{ sucursal_id: number | null }>(ex, 'SELECT sucursal_id FROM usuarios WHERE id = ?', [usuarioId]) : null;
  if (r?.sucursal_id) return r.sucursal_id;
  return (await fila<{ id: number }>(ex, 'SELECT MIN(id) AS id FROM sucursales'))?.id ?? 1;
}
