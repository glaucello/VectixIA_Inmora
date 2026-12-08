import 'server-only';
import { POR_PAGINA_PERSONAS, type DatosPersona, type FilaPersona, type OrigenPersona, type Persona } from '@/dominio/crm';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

// Personas (contactos únicos, O-5): una sola fila por persona aunque sea compradora, propietaria e
// inquilina. Se reconocen por correo o por la clave del teléfono (sin el 9 de los celulares).

/** Qué personas puede ver alguien: las que atiende, cargó o con una oportunidad a su cargo; las de su sucursal; o todas. */
export type AlcancePersonas = { tipo: 'todos' } | { tipo: 'sucursal'; sucursalId: number } | { tipo: 'propios'; usuarioId: number };

export function condicionAlcance(a: AlcancePersonas): { sql: string; params: unknown[] } {
  if (a.tipo === 'sucursal') {
    return {
      sql: '(pe.sucursal_id = ? OR EXISTS (SELECT 1 FROM oportunidades o2 WHERE o2.persona_id = pe.id AND o2.eliminado_en IS NULL AND o2.sucursal_id = ?))',
      params: [a.sucursalId, a.sucursalId],
    };
  }
  if (a.tipo === 'propios') {
    return {
      sql: '(pe.responsable_id = ? OR pe.creado_por = ? OR EXISTS (SELECT 1 FROM oportunidades o2 WHERE o2.persona_id = pe.id AND o2.eliminado_en IS NULL AND o2.responsable_id = ?))',
      params: [a.usuarioId, a.usuarioId, a.usuarioId],
    };
  }
  return { sql: '1 = 1', params: [] };
}

const VIGENTE = 'pe.eliminado_en IS NULL AND pe.fusionada_en_id IS NULL';

export interface PersonaBase {
  id: number;
  nombre: string;
  apellido: string | null;
  email: string | null;
  telefono: string | null;
  telefonoClave: string | null;
  responsableId: number | null;
  sucursalId: number | null;
}

const base = (r: Record<string, unknown>): PersonaBase => ({
  id: Number(r.id),
  nombre: String(r.nombre),
  apellido: (r.apellido as string) ?? null,
  email: (r.email as string) ?? null,
  telefono: (r.telefono as string) ?? null,
  telefonoClave: (r.telefono_e164 as string) ?? null,
  responsableId: r.responsable_id === null ? null : Number(r.responsable_id),
  sucursalId: r.sucursal_id === null ? null : Number(r.sucursal_id),
});

const COLS_BASE = 'pe.id, pe.nombre, pe.apellido, pe.email, pe.telefono, pe.telefono_e164, pe.responsable_id, pe.sucursal_id';

/**
 * La persona que ya existe con ese correo o ese teléfono (primero por correo). Si hay varias, la más
 * antigua: las demás son duplicados para fusionar (Fase 3).
 */
export async function buscarParaUnir(ex: Ejecutor, email: string | null, telefonoClave: string | null, paraActualizar = false): Promise<PersonaBase | null> {
  const lock = paraActualizar ? ' FOR UPDATE' : '';
  if (email) {
    const r = await fila<Record<string, unknown>>(ex, `SELECT ${COLS_BASE} FROM personas pe WHERE pe.email = ? AND ${VIGENTE} ORDER BY pe.id LIMIT 1${lock}`, [email]);
    if (r) return base(r);
  }
  if (telefonoClave) {
    const r = await fila<Record<string, unknown>>(ex, `SELECT ${COLS_BASE} FROM personas pe WHERE pe.telefono_e164 = ? AND ${VIGENTE} ORDER BY pe.id LIMIT 1${lock}`, [telefonoClave]);
    if (r) return base(r);
  }
  return null;
}

/** Otra persona (no esta) con el mismo correo o teléfono: para avisar al editar. */
export async function otraCon(ex: Ejecutor, id: number | null, email: string | null, telefonoClave: string | null): Promise<{ id: number; nombre: string } | null> {
  if (!email && !telefonoClave) return null;
  return fila<{ id: number; nombre: string }>(
    ex,
    `SELECT pe.id, CONCAT_WS(' ', pe.nombre, pe.apellido) AS nombre FROM personas pe
      WHERE ${VIGENTE} AND pe.id <> ? AND ((? IS NOT NULL AND pe.email = ?) OR (? IS NOT NULL AND pe.telefono_e164 = ?)) ORDER BY pe.id LIMIT 1`,
    [id ?? 0, email, email, telefonoClave, telefonoClave],
  );
}

export async function basePorId(ex: Ejecutor, id: number, paraActualizar = false): Promise<PersonaBase | null> {
  const r = await fila<Record<string, unknown>>(ex, `SELECT ${COLS_BASE} FROM personas pe WHERE pe.id = ? AND ${VIGENTE}${paraActualizar ? ' FOR UPDATE' : ''}`, [id]);
  return r && base(r);
}

export async function crear(
  ex: Ejecutor,
  d: { nombre: string; apellido: string | null; email: string | null; telefono: string | null; telefonoClave: string | null; origen: OrigenPersona; origenDetalle?: string | null; responsableId: number | null; sucursalId: number | null; notas?: string | null; documentoTipo?: DatosPersona['documentoTipo']; documentoNro?: string | null; creadoPor: number | null },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO personas (nombre, apellido, email, telefono, telefono_e164, origen, origen_detalle, responsable_id, sucursal_id, notas, documento_tipo, documento_nro, creado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.nombre,
      d.apellido,
      d.email,
      d.telefono,
      d.telefonoClave,
      d.origen,
      d.origenDetalle ?? null,
      d.responsableId,
      d.sucursalId,
      d.notas ?? null,
      d.documentoTipo ?? null,
      d.documentoNro ?? null,
      d.creadoPor,
    ],
  );
  return Number(r.insertId);
}

/** Completa lo que falta (nunca pisa un dato cargado): el apellido, el correo o el teléfono nuevos. */
export async function completar(ex: Ejecutor, id: number, d: { apellido: string | null; email: string | null; telefono: string | null; telefonoClave: string | null; responsableId?: number | null }): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE personas SET apellido = COALESCE(apellido, ?), email = COALESCE(email, ?),
            telefono = IF(telefono_e164 IS NULL, COALESCE(?, telefono), telefono), telefono_e164 = COALESCE(telefono_e164, ?),
            responsable_id = COALESCE(responsable_id, ?)
      WHERE id = ?`,
    [d.apellido, d.email, d.telefono, d.telefonoClave, d.responsableId ?? null, id],
  );
}

export async function editar(ex: Ejecutor, id: number, d: DatosPersona & { telefonoClave: string | null }): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE personas SET nombre = ?, apellido = ?, email = ?, telefono = ?, telefono_e164 = ?, documento_tipo = ?, documento_nro = ?, origen = ?, notas = ?, responsable_id = ?
      WHERE id = ?`,
    [d.nombre, d.apellido, d.email, d.telefono, d.telefonoClave, d.documentoTipo, d.documentoNro, d.origen, d.notas, d.responsableId, id],
  );
}

export async function asignarResponsable(ex: Ejecutor, id: number, responsableId: number | null): Promise<void> {
  await ejecutar(ex, 'UPDATE personas SET responsable_id = ? WHERE id = ?', [responsableId, id]);
}

export async function puedeVer(ex: Ejecutor, id: number, a: AlcancePersonas): Promise<boolean> {
  const c = condicionAlcance(a);
  return !!(await fila(ex, `SELECT 1 AS ok FROM personas pe WHERE pe.id = ? AND ${VIGENTE} AND ${c.sql}`, [id, ...c.params]));
}


export async function listar(ex: Ejecutor, f: { q: string | null; responsableId: number | null; pagina: number }, a: AlcancePersonas): Promise<{ filas: FilaPersona[]; total: number }> {
  const c = condicionAlcance(a);
  const donde = [VIGENTE, c.sql];
  const params: unknown[] = [...c.params];
  if (f.q) {
    const q = `%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const digitos = f.q.replace(/\D/g, '');
    donde.push(`(CONCAT_WS(' ', pe.nombre, pe.apellido) LIKE ? OR pe.email LIKE ?${digitos.length >= 6 ? ' OR pe.telefono_e164 LIKE ?' : ''})`);
    params.push(q, q);
    if (digitos.length >= 6) params.push(`%${digitos}%`);
  }
  if (f.responsableId) {
    donde.push('pe.responsable_id = ?');
    params.push(f.responsableId);
  }
  const where = donde.join(' AND ');
  const total = Number((await fila<{ n: number }>(ex, `SELECT COUNT(*) AS n FROM personas pe WHERE ${where}`, params))?.n ?? 0);
  const desde = (Math.max(1, f.pagina) - 1) * POR_PAGINA_PERSONAS;
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT pe.id, pe.nombre, pe.apellido, pe.email, pe.telefono, pe.origen, u.nombre AS responsable,
            (SELECT COUNT(*) FROM oportunidades o JOIN etapas_embudo e ON e.id = o.etapa_id
              WHERE o.persona_id = pe.id AND o.eliminado_en IS NULL AND e.resultado = 'abierta') AS abiertas,
            GREATEST(pe.actualizado_en, COALESCE((SELECT MAX(i.ocurrio_en) FROM interacciones i WHERE i.persona_id = pe.id), pe.actualizado_en)) AS actividad
       FROM personas pe LEFT JOIN usuarios u ON u.id = pe.responsable_id
      WHERE ${where}
      ORDER BY actividad DESC, pe.id DESC
      LIMIT ${POR_PAGINA_PERSONAS} OFFSET ${desde}`,
    params,
  );
  return {
    total,
    filas: r.map((x) => ({
      id: Number(x.id),
      nombre: String(x.nombre),
      apellido: (x.apellido as string) ?? null,
      email: (x.email as string) ?? null,
      telefono: (x.telefono as string) ?? null,
      responsable: (x.responsable as string) ?? null,
      origen: x.origen as OrigenPersona,
      oportunidadesAbiertas: Number(x.abiertas),
      ultimaActividad: (x.actividad as Date).toISOString(),
    })),
  };
}

export async function porId(ex: Ejecutor, id: number): Promise<Persona | null> {
  const r = await fila<Record<string, unknown>>(
    ex,
    `SELECT pe.*, u.nombre AS responsable, EXISTS (SELECT 1 FROM cuentas_portal c WHERE c.persona_id = pe.id AND c.eliminado_en IS NULL) AS cuenta
       FROM personas pe LEFT JOIN usuarios u ON u.id = pe.responsable_id WHERE pe.id = ? AND ${VIGENTE}`,
    [id],
  );
  if (!r) return null;
  const cons = await filas<{ finalidad: string; otorgado: number; creado_en: Date }>(
    ex,
    `SELECT c.finalidad, c.otorgado, c.creado_en FROM consentimientos c
      WHERE c.persona_id = ? AND c.id = (SELECT MAX(c2.id) FROM consentimientos c2 WHERE c2.persona_id = c.persona_id AND c2.finalidad = c.finalidad)
      ORDER BY c.finalidad`,
    [id],
  );
  return {
    id: Number(r.id),
    nombre: String(r.nombre),
    apellido: (r.apellido as string) ?? null,
    email: (r.email as string) ?? null,
    telefono: (r.telefono as string) ?? null,
    telefonoClave: (r.telefono_e164 as string) ?? null,
    documentoTipo: (r.documento_tipo as DatosPersona['documentoTipo']) ?? null,
    documentoNro: (r.documento_nro as string) ?? null,
    origen: r.origen as OrigenPersona,
    notas: (r.notas as string) ?? null,
    responsableId: r.responsable_id === null ? null : Number(r.responsable_id),
    responsable: (r.responsable as string) ?? null,
    creadoEn: (r.creado_en as Date).toISOString(),
    cuentaPortal: Number(r.cuenta) === 1,
    consentimientos: cons.map((c) => ({ finalidad: c.finalidad, otorgado: Number(c.otorgado) === 1, en: c.creado_en.toISOString() })),
  };
}

export async function registrarConsentimiento(
  ex: Ejecutor,
  d: {
    personaId: number;
    finalidad: 'contacto' | 'tratamiento_datos' | 'comunicaciones_comerciales' | 'whatsapp';
    otorgado: boolean;
    version: string;
    canal: 'formulario_web' | 'whatsapp' | 'presencial' | 'telefono';
    formulario: string | null;
    ip: string | null;
    agente: string | null;
    registradoPor: number | null;
  },
): Promise<void> {
  await ejecutar(
    ex,
    'INSERT INTO consentimientos (persona_id, finalidad, otorgado, texto_version, canal, formulario, ip, agente, registrado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [d.personaId, d.finalidad, d.otorgado ? 1 : 0, d.version, d.canal, d.formulario, d.ip, d.agente?.slice(0, 255) ?? null, d.registradoPor],
  );
}

/** Propiedades de las que la persona es titular (propietaria), para la ficha 360. */
export async function propiedadesDe(ex: Ejecutor, personaId: number): Promise<{ id: number; codigo: string; titulo: string | null; estado: string }[]> {
  const r = await filas<{ id: number; codigo: string; titulo: string | null; estado: string }>(
    ex,
    `SELECT DISTINCT p.id, p.codigo, p.titulo, p.estado FROM propiedad_titulares t JOIN propiedades p ON p.id = t.propiedad_id
      WHERE t.persona_id = ? AND p.eliminado_en IS NULL ORDER BY p.id DESC LIMIT 50`,
    [personaId],
  );
  return r.map((x) => ({ ...x, id: Number(x.id) }));
}
