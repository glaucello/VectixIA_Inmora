import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DATOS_VECTIXIA, coloresValidos, problemaDeLogo, medidasImagen, type VarianteLogo, revisarDatos, type DatosMarca, type DetalleManual, type FuenteOpcion, type ManualResumen, type PosicionMarcaAgua } from '@/dominio/marca';
import { marcaDesdeFila } from '@/dominio/tema';
import type { Revision } from '@/dominio/tokens-marca';
import { rutaSegura } from '../archivos';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/marca';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Configuración → Identidad de marca. Editar borradores y crear manuales: marca.editar.
// Publicar una versión y aplicar un manual (cambian lo que ve todo el mundo): marca.publicar.

const noEncontrado = () => new ErrorApp(404, 'no_encontrado', 'No encontramos ese manual de marca.');

function resumen(f: repo.ManualFila): ManualResumen {
  return {
    id: f.id,
    nombre: f.nombre,
    descripcion: f.descripcion,
    aplicado: f.aplicado === 1,
    archivado: f.archivado === 1,
    versionPublicada: f.version_publicada,
    tieneBorrador: f.version_borrador !== null,
    nombreComercial: f.nombre_comercial ?? '',
    colorPrimario: f.color_primario ?? DATOS_VECTIXIA.colorPrimario,
    colorSecundario: f.color_secundario ?? DATOS_VECTIXIA.colorSecundario,
  };
}

function datosDeVersion(v: repo.VersionFila): DatosMarca {
  return {
    ...marcaDesdeFila(v),
    nombreComercial: v.nombre_comercial,
    eslogan: v.eslogan ?? '',
    marcaAguaActiva: v.marca_agua_activa === 1,
    marcaAguaPosicion: v.marca_agua_posicion as PosicionMarcaAgua,
    marcaAguaOpacidad: Number(v.marca_agua_opacidad),
    mostrarDesarrolladoPor: v.mostrar_desarrollado_por === 1,
  };
}

const logosDe = (v: Pick<repo.VersionFila, 'logo_archivo' | 'logo_negativo_archivo' | 'isotipo_archivo'>): repo.LogosFila => ({
  principal: v.logo_archivo,
  negativo: v.logo_negativo_archivo,
  isotipo: v.isotipo_archivo,
});

const aVersion = (d: DatosMarca): repo.DatosVersion => ({ ...d, nombreComercial: d.nombreComercial.trim(), eslogan: d.eslogan.trim() || null });

async function clavesFuentes(ex: Ejecutor): Promise<string[]> {
  return (await repo.catalogoFuentes(ex)).map((f) => f.clave);
}

/** Nombre repetido: la base lo rechaza con su índice único; acá se traduce a un mensaje claro. */
function nombreRepetido(e: unknown): never {
  if ((e as { code?: string })?.code === 'ER_DUP_ENTRY') throw new ErrorApp(409, 'nombre_repetido', 'Ya hay un manual con ese nombre.');
  throw e;
}

export async function listarManuales(u: Usuario): Promise<ManualResumen[]> {
  exigir(u, 'marca.editar');
  return (await repo.listarManuales(pool())).map(resumen);
}

export async function fuentesDisponibles(u: Usuario): Promise<(FuenteOpcion & { regular: string; semi: string; negrita: string })[]> {
  exigir(u, 'marca.editar');
  return (await repo.catalogoFuentes(pool())).map((f) => ({ clave: f.clave, nombre: f.nombre, regular: f.archivo_regular, semi: f.archivo_semi, negrita: f.archivo_negrita }));
}

export async function detalleManual(u: Usuario, id: number): Promise<DetalleManual> {
  exigir(u, 'marca.editar');
  const m = await repo.buscarManual(pool(), id);
  if (!m) throw noEncontrado();
  const vs = await repo.versiones(pool(), id);
  const actual = vs.find((v) => v.estado === 'borrador') ?? vs.find((v) => v.estado === 'publicada');
  return {
    manual: resumen(m),
    datos: actual ? datosDeVersion(actual) : { ...DATOS_VECTIXIA },
    version: actual?.version ?? 0,
    estado: actual?.estado === 'publicada' ? 'publicada' : 'borrador',
    logos: actual ? logosDe(actual) : { ...repo.SIN_LOGOS },
    historial: vs.map((v) => ({
      version: v.version,
      estado: v.estado,
      publicadoEn: v.publicado_en?.toISOString() ?? null,
      publicadoPor: v.publicado_por_nombre,
      actualizadoEn: v.actualizado_en.toISOString(),
    })),
  };
}

/**
 * Manual nuevo: arranca con un borrador copiado de otro manual (por defecto, el aplicado), así nadie
 * empieza de cero. Se publica y se aplica cuando esté listo.
 */
export async function crearManual(
  u: Usuario,
  d: { nombre: string; descripcion: string | null; copiarDe?: number },
  ip: string | null,
): Promise<number> {
  exigir(u, 'marca.editar');
  return enTransaccion(async (cx) => {
    const origenId = d.copiarDe ?? (await repo.manualAplicadoId(cx));
    let base: DatosMarca = { ...DATOS_VECTIXIA };
    let logos = repo.SIN_LOGOS;
    if (origenId) {
      const vs = await repo.versiones(cx, origenId);
      if (d.copiarDe && !vs.length) throw noEncontrado();
      const v = vs.find((x) => x.estado === 'borrador') ?? vs.find((x) => x.estado === 'publicada');
      if (v) [base, logos] = [datosDeVersion(v), logosDe(v)];
    }
    const id = await repo.crearManual(cx, { nombre: d.nombre.trim(), descripcion: d.descripcion?.trim() || null, creadoPor: u.id }).catch(nombreRepetido);
    await repo.crearBorrador(cx, id, aVersion(base), u.id, logos);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'marca.manual_crear', entidad: 'manual_marca', entidadId: id, detalle: { nombre: d.nombre, copiadoDe: origenId }, ip });
    return id;
  });
}

export async function editarManual(u: Usuario, id: number, d: { nombre: string; descripcion: string | null }, ip: string | null): Promise<void> {
  exigir(u, 'marca.editar');
  await enTransaccion(async (cx) => {
    const m = await repo.buscarManual(cx, id, true);
    if (!m) throw noEncontrado();
    await repo.editarManual(cx, id, { nombre: d.nombre.trim(), descripcion: d.descripcion?.trim() || null }).catch(nombreRepetido);
    await auditoria.registrar(cx, {
      usuarioId: u.id,
      accion: 'marca.manual_editar',
      entidad: 'manual_marca',
      entidadId: id,
      antes: { nombre: m.nombre, descripcion: m.descripcion },
      despues: d,
      ip,
    });
  });
}

/** Guarda el borrador (lo crea si no había). Se permite con avisos o errores de contraste: bloquean al publicar. */
export async function guardarBorrador(u: Usuario, id: number, d: DatosMarca, ip: string | null): Promise<Revision> {
  exigir(u, 'marca.editar');
  if (!coloresValidos(d)) throw new ErrorApp(400, 'color_invalido', 'Los colores van en formato #RRGGBB.');
  return enTransaccion(async (cx) => {
    const m = await repo.buscarManual(cx, id, true);
    if (!m) throw noEncontrado();
    if (m.archivado) throw new ErrorApp(409, 'archivado', 'El manual está archivado. Recuperalo para editarlo.');
    const fuentes = await clavesFuentes(cx);
    if (!fuentes.includes(d.fuenteTitulos) || !fuentes.includes(d.fuenteTexto)) {
      throw new ErrorApp(400, 'fuente_invalida', 'Elegí fuentes del catálogo.');
    }
    if (!(await repo.actualizarBorrador(cx, id, aVersion(d)))) {
      const publicada = (await repo.versiones(cx, id)).find((v) => v.estado === 'publicada');
      await repo.crearBorrador(cx, id, aVersion(d), u.id, publicada ? logosDe(publicada) : repo.SIN_LOGOS);
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'marca.borrador_guardar', entidad: 'manual_marca', entidadId: id, despues: d, ip });
    return revisarDatos(d, fuentes);
  });
}

export async function descartarBorrador(u: Usuario, id: number, ip: string | null): Promise<void> {
  exigir(u, 'marca.editar');
  let logos: (string | null)[] = [];
  await enTransaccion(async (cx) => {
    const m = await repo.buscarManual(cx, id, true);
    if (!m) throw noEncontrado();
    if (m.version_publicada === null) throw new ErrorApp(409, 'sin_publicada', 'Este manual todavía no tiene una versión publicada: no hay a qué volver.');
    const borrador = (await repo.versiones(cx, id)).find((v) => v.estado === 'borrador');
    if (borrador) logos = Object.values(logosDe(borrador));
    if (!(await repo.borrarBorrador(cx, id))) throw new ErrorApp(409, 'sin_borrador', 'No hay cambios sin publicar.');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'marca.borrador_descartar', entidad: 'manual_marca', entidadId: id, ip });
  });
  await borrarHuerfanos(logos);
}

/** Publica el borrador. Si el manual está aplicado, el cambio se ve enseguida en todo el sistema. */
export async function publicar(u: Usuario, id: number, ip: string | null): Promise<void> {
  exigir(u, 'marca.publicar');
  await enTransaccion(async (cx) => {
    const m = await repo.buscarManual(cx, id, true);
    if (!m) throw noEncontrado();
    if (m.archivado) throw new ErrorApp(409, 'archivado', 'El manual está archivado.');
    const borrador = (await repo.versiones(cx, id)).find((v) => v.estado === 'borrador');
    if (!borrador) throw new ErrorApp(409, 'sin_borrador', 'No hay cambios para publicar.');
    const r = revisarDatos(datosDeVersion(borrador), await clavesFuentes(cx));
    if (r.errores.length) throw new ErrorApp(400, 'marca_ilegible', `No se puede publicar: ${r.errores.join(' ')}`);
    await repo.publicarBorrador(cx, id, u.id);
    await auditoria.registrar(cx, {
      usuarioId: u.id,
      accion: 'marca.publicar',
      entidad: 'manual_marca',
      entidadId: id,
      detalle: { version: borrador.version, aplicado: m.aplicado === 1 },
      ip,
    });
  });
}

/** Aplica un manual a todo el sistema. Uno solo aplicado: el anterior deja de estarlo en la misma transacción. */
export async function aplicar(u: Usuario, id: number, ip: string | null): Promise<void> {
  exigir(u, 'marca.publicar');
  await enTransaccion(async (cx) => {
    const anterior = await repo.manualAplicadoId(cx);
    const m = await repo.buscarManual(cx, id, true);
    if (!m) throw noEncontrado();
    if (m.aplicado) return;
    if (m.archivado) throw new ErrorApp(409, 'archivado', 'El manual está archivado. Recuperalo para aplicarlo.');
    if (m.version_publicada === null) throw new ErrorApp(409, 'sin_publicada', 'Publicá el manual antes de aplicarlo.');
    if (anterior) await repo.cambiarAplicado(cx, anterior, false, u.id);
    await repo.cambiarAplicado(cx, id, true, u.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'marca.aplicar', entidad: 'manual_marca', entidadId: id, antes: { aplicado: anterior }, despues: { aplicado: id }, ip });
  });
}

export async function archivar(u: Usuario, id: number, archivado: boolean, ip: string | null): Promise<void> {
  exigir(u, 'marca.editar');
  await enTransaccion(async (cx) => {
    const m = await repo.buscarManual(cx, id, true);
    if (!m) throw noEncontrado();
    if (archivado && m.aplicado) throw new ErrorApp(409, 'aplicado', 'No se puede archivar el manual aplicado. Aplicá otro primero.');
    await repo.cambiarArchivado(cx, id, archivado);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: archivado ? 'marca.archivar' : 'marca.recuperar', entidad: 'manual_marca', entidadId: id, ip });
  });
}

// ---------- Logos ----------
// Cada versión del manual tiene sus logos: subir o quitar uno cambia el BORRADOR (si no había, se
// crea a partir de la publicada) y se ve en todo el sistema recién al publicar. Los archivos se
// guardan con nombre al azar en UPLOADS_DIR/marca y se borran solo cuando ninguna versión los usa.

const SUBCARPETA = 'marca';

/** Borrador del manual (lo crea a partir de la versión publicada si no había). Bloquea el manual. */
async function borradorPara(cx: Ejecutor, u: Usuario, id: number): Promise<repo.VersionFila> {
  const m = await repo.buscarManual(cx, id, true);
  if (!m) throw noEncontrado();
  if (m.archivado) throw new ErrorApp(409, 'archivado', 'El manual está archivado. Recuperalo para editarlo.');
  let vs = await repo.versiones(cx, id);
  if (!vs.some((v) => v.estado === 'borrador')) {
    const publicada = vs.find((v) => v.estado === 'publicada');
    await repo.crearBorrador(cx, id, aVersion(publicada ? datosDeVersion(publicada) : DATOS_VECTIXIA), u.id, publicada ? logosDe(publicada) : repo.SIN_LOGOS);
    vs = await repo.versiones(cx, id);
  }
  return vs.find((v) => v.estado === 'borrador')!;
}

async function borrarHuerfanos(archivos: (string | null)[]): Promise<void> {
  for (const a of new Set(archivos.filter((x): x is string => !!x))) {
    if ((await repo.usosDeArchivo(pool(), a)) === 0) await unlink(rutaSegura(SUBCARPETA, a)).catch(() => {});
  }
}

export async function subirLogo(u: Usuario, id: number, variante: VarianteLogo, contenido: Buffer, ip: string | null): Promise<void> {
  exigir(u, 'marca.editar');
  const problema = problemaDeLogo(contenido, variante);
  if (problema) throw new ErrorApp(400, 'logo_invalido', problema);
  const formato = medidasImagen(contenido)!.formato;
  const relativa = path.posix.join(SUBCARPETA, `${randomUUID()}.${formato}`);
  const destino = rutaSegura(SUBCARPETA, relativa);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, contenido, { flag: 'wx' });
  let anterior: string | null = null;
  try {
    await enTransaccion(async (cx) => {
      const b = await borradorPara(cx, u, id);
      anterior = logosDe(b)[variante];
      await repo.guardarLogo(cx, id, variante, relativa);
      await auditoria.registrar(cx, {
        usuarioId: u.id,
        accion: 'marca.logo_subir',
        entidad: 'manual_marca',
        entidadId: id,
        detalle: { variante, version: b.version, bytes: contenido.length },
        ip,
      });
    });
  } catch (e) {
    await unlink(destino).catch(() => {});
    throw e;
  }
  await borrarHuerfanos([anterior]);
}

export async function quitarLogo(u: Usuario, id: number, variante: VarianteLogo, ip: string | null): Promise<void> {
  exigir(u, 'marca.editar');
  let anterior: string | null = null;
  await enTransaccion(async (cx) => {
    const b = await borradorPara(cx, u, id);
    anterior = logosDe(b)[variante];
    if (!anterior) return;
    await repo.guardarLogo(cx, id, variante, null);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'marca.logo_quitar', entidad: 'manual_marca', entidadId: id, detalle: { variante, version: b.version }, ip });
  });
  await borrarHuerfanos([anterior]);
}

async function leerLogo(relativa: string | null): Promise<{ contenido: Buffer; mime: string }> {
  if (!relativa) throw new ErrorApp(404, 'sin_logo', 'No hay un logo propio cargado.');
  const contenido = await readFile(rutaSegura(SUBCARPETA, relativa)).catch(() => null);
  if (!contenido) throw new ErrorApp(404, 'sin_logo', 'No se encontró el archivo del logo.');
  return { contenido, mime: relativa.endsWith('.png') ? 'image/png' : 'image/jpeg' };
}

/** Logo de la versión que muestra el editor (borrador o publicada). */
export async function logoDelManual(u: Usuario, id: number, variante: VarianteLogo): Promise<{ contenido: Buffer; mime: string }> {
  exigir(u, 'marca.editar');
  const vs = await repo.versiones(pool(), id);
  const actual = vs.find((v) => v.estado === 'borrador') ?? vs.find((v) => v.estado === 'publicada');
  if (!actual) throw noEncontrado();
  return leerLogo(logosDe(actual)[variante]);
}

/** Logo del manual aplicado (versión publicada), sin sesión: es la imagen pública de la marca. */
export async function logoDelSitio(variante: VarianteLogo): Promise<{ contenido: Buffer; mime: string }> {
  const f = await repo.marcaAplicada(pool());
  return leerLogo(f ? logosDe(f)[variante] : null);
}

/**
 * Marca de agua vigente para las fotos (versión publicada del manual aplicado), o null si está apagada.
 * Usa el logo negativo (pensado para fondos oscuros); si la marca no subió uno, el de VectixIA.
 */
export async function marcaDeAgua(): Promise<{ logo: Buffer; posicion: PosicionMarcaAgua; opacidad: number } | null> {
  const f = await repo.marcaAplicada(pool());
  if (!f || f.marca_agua_activa !== 1) return null;
  const propio = f.logo_negativo_archivo ? await readFile(rutaSegura(SUBCARPETA, f.logo_negativo_archivo)).catch(() => null) : null;
  const logo = propio ?? (await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), 'public', 'marca', 'logo-vectixia-blanco.png')));
  return { logo, posicion: f.marca_agua_posicion, opacidad: Number(f.marca_agua_opacidad) };
}
