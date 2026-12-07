import 'server-only';
import {
  claveTexto,
  COLUMNAS,
  leerMoneda,
  leerNumero,
  mapearEncabezados,
  OPERACION_DE_COLUMNA,
  type EstadoFila,
  type FilaImportacion,
  type Importacion,
} from '@/dominio/importacion';
import { slug } from '@/dominio/maestros';
import { NOMBRE_OPERACION, precioTexto, type DatosPropiedad, type OperacionPropiedad } from '@/dominio/propiedades';
import { enTransaccion, pool } from '../db';
import { DatosPropiedad as EsquemaPropiedad } from '../esquemas/propiedades';
import { ErrorArchivo, leerPlanilla } from '../importacion/archivo';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/importaciones';
import * as maestros from '../repos/maestros';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import { tienePermiso } from './permisos';
import { crearEn } from './propiedades';
import type { Usuario } from './sesion';

// Importación de cartera desde la plantilla propia (CSV o Excel). Dos pasos: primero se lee y se
// valida cada fila (nada se crea); la persona revisa errores y advertencias y recién entonces
// confirma. Cada fila se crea en su propia transacción: si una falla, las demás siguen.

interface DatosFila {
  original: Record<string, string>;
  datos: DatosPropiedad | null;
  estado: 'borrador' | 'activa';
  resumen: string;
}

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa importación.');

/** Resolución de textos contra los maestros, con caché por archivo. */
async function referencias(ex: Ejecutor) {
  const [tipos, amenities, agentes, direcciones] = await Promise.all([maestros.tipos(ex), maestros.amenities(ex), repo.agentesConCorreo(ex), repo.direccionesExistentes(ex)]);
  const cacheUbic = new Map<string, { id: number; ruta: string } | string>();

  const tipo = (t: string) => {
    const s = slug(t);
    return tipos.find((x) => x.activo && (slug(x.nombre) === s || slug(x.clave) === s || x.nombre.split('/').some((p) => slug(p) === s)));
  };
  const amenity = (t: string) => {
    const s = slug(t);
    return amenities.find((x) => x.activo && (slug(x.nombre) === s || slug(x.clave) === s));
  };
  const agente = (t: string) => {
    const s = t.trim().toLowerCase();
    return agentes.find((a) => a.email.toLowerCase() === s) ?? agentes.find((a) => slug(a.nombre) === slug(t));
  };

  /** "Palermo" o "Palermo, CABA" → ubicación; si es ambigua, explica cómo desambiguar. */
  const ubicacion = async (t: string): Promise<{ id: number; ruta: string } | string> => {
    const clave = slug(t);
    const enCache = cacheUbic.get(clave);
    if (enCache) return enCache;
    const partes = t.split(',').map((p) => p.trim()).filter(Boolean);
    const cands = await repo.candidatasUbicacion(ex, t.trim(), partes[0] ?? '');
    const contexto = partes.slice(1).map(slug);
    let r: { id: number; ruta: string } | string;
    const exacta = cands.find((c) => slug(c.ruta) === clave);
    const conContexto = cands.filter((c) => slug(c.nombre) === slug(partes[0] ?? '') && contexto.every((x) => slug(c.ruta).includes(x)));
    if (exacta) r = exacta;
    else if (conContexto.length === 1) r = conContexto[0]!;
    else if (conContexto.length > 1) {
      // Partido y localidad con el mismo nombre (San Isidro, San Isidro): es el mismo lugar; va la localidad.
      const mas = [...conContexto].sort((a, b) => b.ruta.length - a.ruta.length);
      const anidadas = mas.every((c) => mas[0]!.ruta.endsWith(c.ruta) || mas[0]!.ruta === c.ruta);
      r = anidadas ? mas[0]! : `La ubicación "${t}" es ambigua: escribí, por ejemplo, "${mas.slice(0, 2).map((c) => c.ruta).join('" o "')}".`;
    } else r = `No encontramos la ubicación "${t}". Escribí el barrio o la localidad como figura en Maestros › Ubicaciones.`;
    cacheUbic.set(clave, r);
    return r;
  };

  const claveDir = (d: { ubicacionId: number; calle: string | null; altura: string | null; piso: string | null; depto: string | null }) =>
    d.calle ? [d.ubicacionId, slug(d.calle), slug(d.altura ?? ''), slug(d.piso ?? ''), slug(d.depto ?? '')].join('|') : null;
  const existentes = new Map<string, string>();
  for (const x of direcciones) existentes.set(claveDir({ ubicacionId: x.ubicacion_id, calle: x.calle, altura: x.altura, piso: x.piso, depto: x.depto })!, x.codigo);

  return { tipo, amenity, agente, ubicacion, claveDir, existentes };
}

type Referencias = Awaited<ReturnType<typeof referencias>>;

/** Convierte y valida una fila. No toca la base salvo para leer. */
async function validarFila(u: Usuario, celdas: Record<string, string>, ref: Referencias): Promise<{ datos: DatosPropiedad | null; estado: 'borrador' | 'activa'; errores: string[]; advertencias: string[] }> {
  const errores: string[] = [];
  const advertencias: string[] = [];
  const v = (k: string) => celdas[k] ?? '';
  const num = (k: string, nombre: string) => {
    const n = leerNumero(v(k));
    if (Number.isNaN(n)) errores.push(`${nombre}: "${v(k)}" no es un número.`);
    return n === null || Number.isNaN(n) ? null : n;
  };

  const tipo = v('tipo') ? ref.tipo(v('tipo')) : undefined;
  if (!v('tipo')) errores.push('Falta el tipo.');
  else if (!tipo) errores.push(`Tipo "${v('tipo')}" desconocido: usá uno de Maestros (Departamento, Casa, PH…).`);

  let ubicacionId = 0;
  if (!v('ubicacion')) errores.push('Falta la ubicación.');
  else {
    const r = await ref.ubicacion(v('ubicacion'));
    if (typeof r === 'string') errores.push(r);
    else ubicacionId = r.id;
  }

  const operaciones: OperacionPropiedad[] = [];
  for (const [colPrecio, colMoneda, op, monedaDef] of OPERACION_DE_COLUMNA) {
    const texto = v(colPrecio);
    if (!texto) continue;
    const consultar = claveTexto(texto) === 'consultar';
    const precio = consultar ? null : leerNumero(texto);
    if (precio !== null && (Number.isNaN(precio) || precio <= 0)) {
      errores.push(`Precio de ${NOMBRE_OPERACION[op].toLowerCase()}: "${texto}" no es un precio válido.`);
      continue;
    }
    const moneda = leerMoneda(v(colMoneda), monedaDef);
    if (!moneda) errores.push(`Moneda de ${NOMBRE_OPERACION[op].toLowerCase()}: "${v(colMoneda)}" (usá USD o ARS).`);
    operaciones.push({ operacion: op, precio, moneda: moneda ?? monedaDef, precioVisible: true, periodo: op === 'venta' ? 'total' : op === 'alquiler' ? 'mensual' : 'diario', publicada: true, condiciones: null });
  }
  if (!operaciones.length) errores.push('Falta el precio de venta, alquiler o temporario (o "consultar").');

  const antig = claveTexto(v('antiguedad'));
  const aEstrenar = antig === 'a-estrenar' || antig === 'estrenar' || antig === 'nuevo';
  const moneda = leerMoneda(v('moneda_expensas'), 'ARS');
  if (!moneda) errores.push(`Moneda de expensas: "${v('moneda_expensas')}" (usá USD o ARS).`);

  const amenities: number[] = [];
  for (const nombre of v('caracteristicas').split(/[|,;]/).map((x) => x.trim()).filter(Boolean)) {
    const a = ref.amenity(nombre);
    if (a) amenities.push(a.id);
    else advertencias.push(`Característica "${nombre}" no está en Maestros: se omite.`);
  }

  let captadorId: number | null = null;
  if (v('captador')) {
    const a = ref.agente(v('captador'));
    if (a) captadorId = a.id;
    else errores.push(`Captador "${v('captador')}" no es alguien del equipo con acceso a propiedades.`);
  }

  const est = claveTexto(v('estado'));
  let estado: 'borrador' | 'activa' = 'borrador';
  if (['activa', 'publicada', 'activo'].includes(est)) {
    if (tienePermiso(u, 'propiedades.publicar')) estado = 'activa';
    else errores.push('Estado "activa": no tenés permiso para publicar. Dejalo vacío o en "borrador".');
  } else if (est && est !== 'borrador') errores.push(`Estado "${v('estado')}": usá "borrador" o "activa".`);

  const crudo = {
    tipoId: tipo?.id ?? 1,
    ubicacionId: ubicacionId || 1,
    titulo: v('titulo') || null,
    descripcion: v('descripcion') || null,
    calle: v('calle') || null,
    altura: v('altura') || null,
    piso: v('piso') || null,
    depto: v('depto') || null,
    codigoPostal: v('codigo_postal') || null,
    ambientes: num('ambientes', 'Ambientes'),
    dormitorios: num('dormitorios', 'Dormitorios'),
    banos: num('banos', 'Baños'),
    toilettes: num('toilettes', 'Toilettes'),
    cocheras: num('cocheras', 'Cocheras'),
    supTotal: num('sup_total', 'Sup. total'),
    supCubierta: num('sup_cubierta', 'Sup. cubierta'),
    supSemicubierta: num('sup_semicubierta', 'Sup. semicubierta'),
    supTerreno: num('sup_terreno', 'Sup. terreno'),
    aEstrenar,
    antiguedad: aEstrenar ? null : num('antiguedad', 'Antigüedad'),
    expensas: num('expensas', 'Expensas'),
    monedaExpensas: v('expensas') ? moneda : null,
    captadorId: captadorId ?? u.id,
    operaciones: operaciones.length ? operaciones : [{ operacion: 'venta' as const, precio: null, moneda: 'USD' as const, precioVisible: true, periodo: 'total' as const, publicada: true, condiciones: null }],
    amenities: [...new Set(amenities)],
  };
  // El mismo esquema que el alta manual: largos, rangos y coherencia (cubierta ≤ total, etc.).
  const r = EsquemaPropiedad.safeParse(crudo);
  if (!r.success) {
    const nombres: Record<string, string> = Object.fromEntries(COLUMNAS.map((c) => [c.clave.replace(/_(\w)/g, (_m, l: string) => l.toUpperCase()), c.titulo]));
    for (const i of r.error.issues) {
      const campo = String(i.path[0] ?? '');
      const nombre = nombres[campo] ?? { supTotal: 'Sup. total', supCubierta: 'Sup. cubierta', supSemicubierta: 'Sup. semicubierta', supTerreno: 'Sup. terreno', monedaExpensas: 'Moneda expensas' }[campo] ?? campo;
      const msj = `${nombre}: ${i.message}`;
      if (!errores.some((e) => e.startsWith(`${nombre}:`))) errores.push(msj);
    }
  }
  return { datos: r.success && !errores.length ? r.data : null, estado, errores, advertencias };
}

function resumenDe(celdas: Record<string, string>, d: DatosPropiedad | null): string {
  const dir = [celdas.calle, celdas.altura].filter(Boolean).join(' ');
  const ops = d?.operaciones.map((o) => `${NOMBRE_OPERACION[o.operacion]} ${precioTexto(o)}`).join(' · ');
  return [celdas.tipo, celdas.ubicacion, dir, ops].filter(Boolean).join(' · ').slice(0, 300);
}

// ── Paso 1: leer y validar ────────────────────────────────────────────────────

export async function validarArchivo(u: Usuario, archivo: { nombre: string; datos: Buffer }, ip: string | null): Promise<Importacion> {
  exigir(u, 'propiedades.importar');
  let tabla: string[][];
  try {
    tabla = leerPlanilla(archivo.nombre, archivo.datos);
  } catch (e) {
    if (e instanceof ErrorArchivo) throw new ErrorApp(400, 'archivo_invalido', e.message);
    throw new ErrorApp(400, 'archivo_invalido', 'No pudimos leer el archivo. Guardalo como .xlsx o .csv y probá de nuevo.');
  }
  const [encabezado = [], ...cuerpo] = tabla;
  const mapa = mapearEncabezados(encabezado);
  if (mapa.faltantes.length) {
    throw new ErrorApp(400, 'columnas_faltantes', `Faltan columnas obligatorias: ${mapa.faltantes.join(', ')}. Usá la plantilla (la primera fila tiene que ser el encabezado).`);
  }
  if (!cuerpo.length) throw new ErrorApp(400, 'sin_filas', 'El archivo no tiene filas debajo del encabezado.');

  const db = pool();
  const ref = await referencias(db);
  const vistas = new Map<string, number>();
  const guardadas: repo.FilaGuardada[] = [];
  for (const [i, f] of cuerpo.entries()) {
    const nro = i + 2; // fila como la ve la persona en Excel (la 1 es el encabezado)
    const celdas: Record<string, string> = {};
    for (const [clave, idx] of Object.entries(mapa.indices)) celdas[clave] = (f[idx!] ?? '').slice(0, 7000);
    const r = await validarFila(u, celdas, ref);
    if (r.datos) {
      const clave = ref.claveDir(r.datos);
      if (clave) {
        if (ref.existentes.has(clave)) r.advertencias.push(`Ya hay una propiedad con esa dirección (${ref.existentes.get(clave)}): ¿está repetida?`);
        if (vistas.has(clave)) r.advertencias.push(`Misma dirección que la fila ${vistas.get(clave)}.`);
        else vistas.set(clave, nro);
      }
    }
    const estado: EstadoFila = r.errores.length ? 'error' : r.advertencias.length ? 'advertencia' : 'ok';
    const datos: DatosFila = { original: celdas, datos: r.datos, estado: r.estado, resumen: resumenDe(celdas, r.datos) };
    guardadas.push({ fila: nro, datos, estado, errores: r.errores.length || r.advertencias.length ? { errores: r.errores, advertencias: r.advertencias } : null });
  }

  const conError = guardadas.filter((g) => g.estado === 'error').length;
  const importables = guardadas.length - conError;
  const nombre = archivo.nombre.replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 200) || 'archivo';
  const id = await enTransaccion(async (cx) => {
    const id = await repo.crear(cx, { archivo: nombre, creadoPor: u.id, total: guardadas.length });
    await repo.guardarFilas(cx, id, guardadas);
    await repo.fijarEstado(cx, id, importables ? 'lista' : 'con_errores', { ok: importables, error: conError });
    await auditoria.registrar(cx, {
      usuarioId: u.id,
      accion: 'importaciones.validada',
      entidad: 'importaciones',
      entidadId: id,
      detalle: { archivo: nombre, filas: guardadas.length, errores: conError, columnasIgnoradas: mapa.desconocidos },
      ip,
    });
    return id;
  });
  return (await repo.porId(db, id))!;
}

// ── Consulta ──────────────────────────────────────────────────────────────────

export async function listar(u: Usuario): Promise<Importacion[]> {
  exigir(u, 'propiedades.importar');
  return repo.listar(pool());
}

export async function detalle(u: Usuario, id: number): Promise<{ importacion: Importacion; filas: FilaImportacion[] }> {
  exigir(u, 'propiedades.importar');
  const db = pool();
  const importacion = await repo.porId(db, id);
  if (!importacion) throw noExiste();
  const filas = (await repo.filasDe(db, id)).map((f) => ({
    fila: f.fila,
    estado: f.estado,
    resumen: (f.datos as DatosFila).resumen,
    errores: f.errores?.errores ?? [],
    advertencias: f.errores?.advertencias ?? [],
    propiedadId: f.entidad_id,
    codigo: f.codigo,
  }));
  return { importacion, filas };
}

// ── Paso 2: confirmar ─────────────────────────────────────────────────────────

export async function confirmar(u: Usuario, id: number, o: { incluirAdvertencias: boolean }, ip: string | null): Promise<Importacion> {
  exigir(u, 'propiedades.importar');
  exigir(u, 'propiedades.crear');
  // Paso corto con bloqueo: solo una confirmación a la vez (dos clics no importan dos veces).
  await enTransaccion(async (cx) => {
    const imp = await repo.porId(cx, id, true);
    if (!imp) throw noExiste();
    if (imp.estado === 'importando') throw new ErrorApp(409, 'en_curso', 'Esta importación ya se está procesando.');
    if (imp.estado !== 'lista') throw new ErrorApp(409, 'no_importable', imp.estado === 'terminada' ? 'Esta importación ya se hizo.' : 'Esta importación no tiene filas para importar.');
    await repo.fijarEstado(cx, id, 'importando');
  });

  const db = pool();
  let importadas = 0;
  let fallidas = 0;
  for (const f of await repo.filasDe(db, id)) {
    if (f.estado === 'error' || f.estado === 'importada') continue;
    if (f.estado === 'advertencia' && !o.incluirAdvertencias) {
      await repo.marcarFila(db, id, f.fila, 'omitida', null);
      continue;
    }
    const d = f.datos as DatosFila;
    try {
      if (!d.datos) throw new ErrorApp(400, 'fila_invalida', 'La fila no tiene datos válidos.');
      const r = await enTransaccion((cx) => crearEn(cx, u, d.datos!, ip, 'importacion', d.estado));
      await repo.marcarFila(db, id, f.fila, 'importada', r.id);
      importadas++;
    } catch (e) {
      // Algo cambió entre la validación y la confirmación (un maestro desactivado, por ejemplo).
      const msj = e instanceof ErrorApp ? e.message : 'Error inesperado al crearla.';
      if (!(e instanceof ErrorApp)) console.error('[importacion] fila', f.fila, e);
      await repo.marcarFila(db, id, f.fila, 'error', null, { errores: [msj], advertencias: f.errores?.advertencias ?? [] });
      fallidas++;
    }
  }
  const total = (await repo.filasDe(db, id)).filter((f) => f.estado === 'error').length;
  await repo.fijarEstado(db, id, 'terminada', { ok: importadas, error: total });
  await auditoria.registrar(db, { usuarioId: u.id, accion: 'importaciones.confirmada', entidad: 'importaciones', entidadId: id, detalle: { importadas, fallidas, incluirAdvertencias: o.incluirAdvertencias }, ip });
  return (await repo.porId(db, id))!;
}

export async function cancelar(u: Usuario, id: number, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.importar');
  await enTransaccion(async (cx) => {
    const imp = await repo.porId(cx, id, true);
    if (!imp) throw noExiste();
    if (!['lista', 'con_errores'].includes(imp.estado)) throw new ErrorApp(409, 'no_cancelable', 'Esta importación ya no se puede cancelar.');
    await repo.fijarEstado(cx, id, 'cancelada');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'importaciones.cancelada', entidad: 'importaciones', entidadId: id, ip });
  });
}
