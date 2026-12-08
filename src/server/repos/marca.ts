import 'server-only';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

export interface MarcaAplicadaFila {
  manual_id: number;
  version_id: number;
  manual_nombre: string;
  version: number;
  nombre_comercial: string;
  eslogan: string | null;
  color_primario: string;
  color_secundario: string;
  color_fondo: string;
  color_texto: string;
  fuente_titulos: string;
  fuente_texto: string;
  radio_bordes: string;
  estilo_cabecera: string;
  logo_archivo: string | null;
  logo_negativo_archivo: string | null;
  isotipo_archivo: string | null;
  marca_agua_activa: number;
  marca_agua_posicion: 'inferior_derecha' | 'inferior_izquierda' | 'centro';
  marca_agua_opacidad: number;
  publicado_en: Date;
}

/** Versión publicada del manual aplicado (hay uno solo aplicado y una sola versión publicada por manual). */
export async function marcaAplicada(ex: Ejecutor): Promise<MarcaAplicadaFila | null> {
  return fila<MarcaAplicadaFila>(
    ex,
    `SELECT m.id AS manual_id, im.id AS version_id, m.nombre AS manual_nombre, im.version, im.nombre_comercial, im.eslogan,
            im.color_primario, im.color_secundario, im.color_fondo, im.color_texto, im.fuente_titulos, im.fuente_texto,
            im.radio_bordes, im.estilo_cabecera, im.logo_archivo, im.logo_negativo_archivo, im.isotipo_archivo,
            im.marca_agua_activa, im.marca_agua_posicion, im.marca_agua_opacidad, im.publicado_en
       FROM manuales_marca m
       JOIN identidad_marca im ON im.manual_id = m.id AND im.estado = 'publicada'
      WHERE m.aplicado = 1`,
  );
}

export interface FuenteFila {
  clave: string;
  nombre: string;
  archivo_regular: string;
  archivo_semi: string;
  archivo_negrita: string;
}

export async function fuentes(ex: Ejecutor, claves: string[]): Promise<FuenteFila[]> {
  if (!claves.length) return [];
  return filas<FuenteFila>(
    ex,
    `SELECT clave, nombre, archivo_regular, archivo_semi, archivo_negrita
       FROM fuentes_disponibles WHERE activa = 1 AND clave IN (${claves.map(() => '?').join(', ')})`,
    claves,
  );
}

// ---------- Manuales y versiones (Configuración → Identidad de marca) ----------

export interface ManualFila {
  id: number;
  nombre: string;
  descripcion: string | null;
  aplicado: number;
  archivado: number;
  version_publicada: number | null;
  version_borrador: number | null;
  nombre_comercial: string | null;
  color_primario: string | null;
  color_secundario: string | null;
}

const SELECT_MANUAL = `
  SELECT m.id, m.nombre, m.descripcion, m.aplicado, m.archivado,
         p.version AS version_publicada, b.version AS version_borrador,
         COALESCE(b.nombre_comercial, p.nombre_comercial) AS nombre_comercial,
         COALESCE(b.color_primario, p.color_primario) AS color_primario,
         COALESCE(b.color_secundario, p.color_secundario) AS color_secundario
    FROM manuales_marca m
    LEFT JOIN identidad_marca p ON p.manual_id = m.id AND p.estado = 'publicada'
    LEFT JOIN identidad_marca b ON b.manual_id = m.id AND b.estado = 'borrador'`;

const normalizarManual = (f: ManualFila): ManualFila => ({ ...f, id: Number(f.id) });

export async function listarManuales(ex: Ejecutor): Promise<ManualFila[]> {
  const r = await filas<ManualFila>(ex, `${SELECT_MANUAL} ORDER BY m.aplicado DESC, m.archivado, m.nombre`);
  return r.map(normalizarManual);
}

export async function buscarManual(ex: Ejecutor, id: number, paraActualizar = false): Promise<ManualFila | null> {
  if (paraActualizar) await ejecutar(ex, 'SELECT id FROM manuales_marca WHERE id = ? FOR UPDATE', [id]);
  const r = await fila<ManualFila>(ex, `${SELECT_MANUAL} WHERE m.id = ?`, [id]);
  return r && normalizarManual(r);
}

export async function manualAplicadoId(ex: Ejecutor): Promise<number | null> {
  const r = await fila<{ id: number }>(ex, 'SELECT id FROM manuales_marca WHERE aplicado = 1 FOR UPDATE');
  return r ? Number(r.id) : null;
}

export async function crearManual(ex: Ejecutor, d: { nombre: string; descripcion: string | null; creadoPor: number }): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO manuales_marca (nombre, descripcion, creado_por) VALUES (?, ?, ?)', [d.nombre, d.descripcion, d.creadoPor]);
  return Number(r.insertId);
}

export async function editarManual(ex: Ejecutor, id: number, d: { nombre: string; descripcion: string | null }): Promise<void> {
  await ejecutar(ex, 'UPDATE manuales_marca SET nombre = ?, descripcion = ? WHERE id = ?', [d.nombre, d.descripcion, id]);
}

export async function cambiarAplicado(ex: Ejecutor, id: number, aplicado: boolean, usuarioId: number): Promise<void> {
  if (aplicado) {
    await ejecutar(ex, 'UPDATE manuales_marca SET aplicado = 1, aplicado_por = ?, aplicado_en = UTC_TIMESTAMP(3) WHERE id = ?', [usuarioId, id]);
  } else {
    await ejecutar(ex, 'UPDATE manuales_marca SET aplicado = 0 WHERE id = ?', [id]);
  }
}

export async function cambiarArchivado(ex: Ejecutor, id: number, archivado: boolean): Promise<void> {
  await ejecutar(ex, 'UPDATE manuales_marca SET archivado = ? WHERE id = ?', [archivado ? 1 : 0, id]);
}

export interface VersionFila {
  id: number;
  version: number;
  estado: 'borrador' | 'publicada' | 'archivada';
  nombre_comercial: string;
  eslogan: string | null;
  color_primario: string;
  color_secundario: string;
  color_fondo: string;
  color_texto: string;
  fuente_titulos: string;
  fuente_texto: string;
  radio_bordes: string;
  estilo_cabecera: string;
  marca_agua_activa: number;
  marca_agua_posicion: string;
  marca_agua_opacidad: number;
  mostrar_desarrollado_por: number;
  logo_archivo: string | null;
  logo_negativo_archivo: string | null;
  isotipo_archivo: string | null;
  publicado_en: Date | null;
  publicado_por_nombre: string | null;
  actualizado_en: Date;
}

const COLUMNAS_VERSION = `im.id, im.version, im.estado, im.nombre_comercial, im.eslogan, im.color_primario, im.color_secundario,
  im.color_fondo, im.color_texto, im.fuente_titulos, im.fuente_texto, im.radio_bordes, im.estilo_cabecera,
  im.marca_agua_activa, im.marca_agua_posicion, im.marca_agua_opacidad, im.mostrar_desarrollado_por,
  im.logo_archivo, im.logo_negativo_archivo, im.isotipo_archivo, im.publicado_en, u.nombre AS publicado_por_nombre, im.actualizado_en`;

/** Versiones de un manual, de la más nueva a la más vieja. */
export async function versiones(ex: Ejecutor, manualId: number): Promise<VersionFila[]> {
  const r = await filas<VersionFila>(
    ex,
    `SELECT ${COLUMNAS_VERSION} FROM identidad_marca im LEFT JOIN usuarios u ON u.id = im.publicado_por
      WHERE im.manual_id = ? ORDER BY im.version DESC`,
    [manualId],
  );
  return r.map((v) => ({ ...v, id: Number(v.id) }));
}

export interface DatosVersion {
  nombreComercial: string;
  eslogan: string | null;
  colorPrimario: string;
  colorSecundario: string;
  colorFondo: string;
  colorTexto: string;
  fuenteTitulos: string;
  fuenteTexto: string;
  radioBordes: string;
  estiloCabecera: string;
  marcaAguaActiva: boolean;
  marcaAguaPosicion: string;
  marcaAguaOpacidad: number;
  mostrarDesarrolladoPor: boolean;
}

const valores = (d: DatosVersion) => [
  d.nombreComercial,
  d.eslogan,
  d.colorPrimario,
  d.colorSecundario,
  d.colorFondo,
  d.colorTexto,
  d.fuenteTitulos,
  d.fuenteTexto,
  d.radioBordes,
  d.estiloCabecera,
  d.marcaAguaActiva ? 1 : 0,
  d.marcaAguaPosicion,
  d.marcaAguaOpacidad,
  d.mostrarDesarrolladoPor ? 1 : 0,
];

/** Columna de cada variante de logo. */
export const COLUMNA_LOGO = { principal: 'logo_archivo', negativo: 'logo_negativo_archivo', isotipo: 'isotipo_archivo' } as const;
export type VarianteLogoRepo = keyof typeof COLUMNA_LOGO;
export type LogosFila = Record<VarianteLogoRepo, string | null>;
export const SIN_LOGOS: LogosFila = { principal: null, negativo: null, isotipo: null };

/** Borrador nuevo (versión = la última + 1). Los logos se copian de la versión de la que parte. */
export async function crearBorrador(ex: Ejecutor, manualId: number, d: DatosVersion, creadoPor: number, logos: LogosFila = SIN_LOGOS): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO identidad_marca (manual_id, version, estado, nombre_comercial, eslogan, color_primario, color_secundario,
       color_fondo, color_texto, fuente_titulos, fuente_texto, radio_bordes, estilo_cabecera,
       marca_agua_activa, marca_agua_posicion, marca_agua_opacidad, mostrar_desarrollado_por,
       logo_archivo, logo_negativo_archivo, isotipo_archivo, creado_por)
     SELECT ?, COALESCE(MAX(version), 0) + 1, 'borrador', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
       FROM identidad_marca WHERE manual_id = ?`,
    [manualId, ...valores(d), logos.principal, logos.negativo, logos.isotipo, creadoPor, manualId],
  );
  return Number(r.insertId);
}

export async function actualizarBorrador(ex: Ejecutor, manualId: number, d: DatosVersion): Promise<boolean> {
  const r = await ejecutar(
    ex,
    `UPDATE identidad_marca SET nombre_comercial = ?, eslogan = ?, color_primario = ?, color_secundario = ?, color_fondo = ?,
       color_texto = ?, fuente_titulos = ?, fuente_texto = ?, radio_bordes = ?, estilo_cabecera = ?, marca_agua_activa = ?,
       marca_agua_posicion = ?, marca_agua_opacidad = ?, mostrar_desarrollado_por = ?
     WHERE manual_id = ? AND estado = 'borrador'`,
    [...valores(d), manualId],
  );
  return r.affectedRows === 1;
}

export async function borrarBorrador(ex: Ejecutor, manualId: number): Promise<boolean> {
  const r = await ejecutar(ex, "DELETE FROM identidad_marca WHERE manual_id = ? AND estado = 'borrador'", [manualId]);
  return r.affectedRows === 1;
}

/** Publica el borrador: la publicada anterior pasa a archivada (en la misma transacción). */
export async function publicarBorrador(ex: Ejecutor, manualId: number, usuarioId: number): Promise<void> {
  await ejecutar(ex, "UPDATE identidad_marca SET estado = 'archivada' WHERE manual_id = ? AND estado = 'publicada'", [manualId]);
  await ejecutar(
    ex,
    "UPDATE identidad_marca SET estado = 'publicada', publicado_por = ?, publicado_en = UTC_TIMESTAMP(3) WHERE manual_id = ? AND estado = 'borrador'",
    [usuarioId, manualId],
  );
}

/** Claves de las fuentes activas del catálogo, con su nombre. */
export async function catalogoFuentes(ex: Ejecutor): Promise<FuenteFila[]> {
  return filas<FuenteFila>(ex, 'SELECT clave, nombre, archivo_regular, archivo_semi, archivo_negrita FROM fuentes_disponibles WHERE activa = 1 ORDER BY nombre');
}

/** Cambia un logo del borrador (null = volver al de VectixIA). */
export async function guardarLogo(ex: Ejecutor, manualId: number, variante: VarianteLogoRepo, archivo: string | null): Promise<void> {
  await ejecutar(ex, `UPDATE identidad_marca SET ${COLUMNA_LOGO[variante]} = ? WHERE manual_id = ? AND estado = 'borrador'`, [archivo, manualId]);
}

/** Cuántas versiones (de cualquier manual) usan este archivo: con 0 se puede borrar del disco. */
export async function usosDeArchivo(ex: Ejecutor, archivo: string): Promise<number> {
  const f = await fila<{ n: number }>(
    ex,
    'SELECT COUNT(*) AS n FROM identidad_marca WHERE logo_archivo = ? OR logo_negativo_archivo = ? OR isotipo_archivo = ?',
    [archivo, archivo, archivo],
  );
  return Number(f?.n ?? 0);
}
