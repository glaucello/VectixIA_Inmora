import 'server-only';
import {
  codigoPara,
  LARGOS_PROPIEDAD,
  NOMBRE_ESTADO,
  pidePublicar,
  puntoPublico,
  TRANSICIONES,
  type CambioEstado,
  type CambioPrecio,
  type DatosPropiedad,
  type EstadoPropiedad,
  type FilaPropiedad,
  type FiltrosPropiedades,
  type Propiedad,
} from '@/dominio/propiedades';
import { alcanceDe, tienePermiso, type Permiso } from '@/dominio/permisos';
import { ESTADOS_PORTAL } from '@/dominio/portal-busqueda';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/propiedades';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { ErrorApp, prohibido } from './errores';
import { programar as programarMatching } from './matching';
import { avisarPublicacion } from './propietarios';
import type { Usuario } from './sesion';

// Inventario (M3). Alcance de los permisos: el agente ve y edita las suyas (captadas, a su cargo o
// cargadas por él); la sucursal, las de su sucursal; el resto, todas. Precios, publicación y baja
// tienen permiso propio. Cada cambio de estado y de precio queda en su historial, y todo en la auditoría.

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad.');

/** Alcance de la persona para un permiso sobre la cartera (lo usan también llaves y fotos). */
export async function alcance(ex: Ejecutor, u: Usuario, permiso: Permiso): Promise<repo.Alcance> {
  const a = alcanceDe(u, permiso);
  if (!a) throw prohibido();
  if (a === 'todos') return { tipo: 'todos' };
  if (a === 'sucursal') return { tipo: 'sucursal', sucursalId: await repo.sucursalDe(ex, u.id) };
  return { tipo: 'propios', usuarioId: u.id };
}

function cubre(a: repo.Alcance, d: { captadorId: number | null; responsableId: number | null; creadoPor: number | null; sucursalId: number }): boolean {
  if (a.tipo === 'todos') return true;
  if (a.tipo === 'sucursal') return d.sucursalId === a.sucursalId;
  return [d.captadorId, d.responsableId, d.creadoPor].includes(a.usuarioId);
}

/** Verifica que la persona pueda ver (404 si no) y, si se pide, hacer la acción sobre esa propiedad (403). */
/** La propiedad existe y entra en el alcance de la persona (ver y, si se pide, el permiso indicado). La usan fotos y llaves. */
export async function exigirAcceso(ex: Ejecutor, u: Usuario, id: number, permiso?: Permiso): Promise<void> {
  return acceso(ex, u, id, permiso);
}

async function acceso(ex: Ejecutor, u: Usuario, id: number, permiso?: Permiso): Promise<void> {
  const d = await repo.duenos(ex, id);
  if (!d || !cubre(await alcance(ex, u, 'propiedades.ver'), d)) throw noExiste();
  if (permiso && !cubre(await alcance(ex, u, permiso), d)) throw prohibido();
}

export async function listar(u: Usuario, f: FiltrosPropiedades): Promise<{ filas: FilaPropiedad[]; total: number }> {
  exigir(u, 'propiedades.ver');
  const db = pool();
  return repo.listar(db, f, await alcance(db, u, 'propiedades.ver'));
}

export interface Detalle {
  propiedad: Propiedad;
  estados: CambioEstado[];
  precios: CambioPrecio[];
  /** Centro del barrio o localidad: para avisar si el punto quedó lejos. */
  centroZona: { lat: number; lon: number } | null;
  puede: { editar: boolean; precio: boolean; publicar: boolean; baja: boolean };
}

export async function detalle(u: Usuario, id: number): Promise<Detalle> {
  exigir(u, 'propiedades.ver');
  const db = pool();
  await acceso(db, u, id);
  const d = (await repo.duenos(db, id))!;
  const puedeSobre = async (p: Permiso) => tienePermiso(u, p) && cubre(await alcance(db, u, p), d);
  const [propiedad, estados, precios, editar, precio, publicar, baja] = await Promise.all([
    repo.porId(db, id),
    repo.historialEstados(db, id),
    repo.historialPrecios(db, id),
    puedeSobre('propiedades.editar'),
    puedeSobre('propiedades.precio'),
    puedeSobre('propiedades.publicar'),
    puedeSobre('propiedades.baja'),
  ]);
  if (!propiedad) throw noExiste();
  const centroZona = await repo.centroDe(db, propiedad.ubicacionId);
  return { propiedad, estados, precios, centroZona, puede: { editar, precio: editar && precio, publicar, baja } };
}

/** Opciones para el formulario: el equipo que puede captar. */
export async function agentes(u: Usuario): Promise<{ id: number; nombre: string }[]> {
  exigir(u, 'propiedades.ver');
  return repo.agentes(pool());
}

// ── Validaciones comunes ──────────────────────────────────────────────────────

async function validar(ex: Ejecutor, u: Usuario, d: DatosPropiedad, antes: Propiedad | null, permisoAlcance: Permiso): Promise<DatosPropiedad> {
  if (!(await repo.tipoActivo(ex, d.tipoId, antes?.tipoId))) throw new ErrorApp(400, 'tipo_invalido', 'Elegí un tipo de propiedad de la lista.');
  const ub = await repo.ubicacionParaPropiedad(ex, d.ubicacionId);
  if (!ub || (!ub.activa && d.ubicacionId !== antes?.ubicacionId)) throw new ErrorApp(400, 'ubicacion_invalida', 'Elegí una ubicación de la lista.');
  if (ub.tipo === 'provincia') throw new ErrorApp(400, 'ubicacion_amplia', 'Elegí al menos el partido o la localidad, no solo la provincia.');

  // Captador y responsable: alguien del equipo. Quien solo ve lo propio no carga a nombre de otro.
  let captadorId = d.captadorId ?? (antes ? antes.captadorId : u.id);
  for (const [campo, valor] of [
    ['captador', captadorId],
    ['responsable', d.responsableId],
  ] as const) {
    if (valor !== null && valor !== (campo === 'captador' ? antes?.captadorId : antes?.responsableId) && !(await repo.esAgente(ex, valor))) {
      throw new ErrorApp(400, `${campo}_invalido`, `El ${campo} tiene que ser alguien del equipo con acceso a propiedades.`);
    }
  }
  if ((await alcance(ex, u, permisoAlcance)).tipo === 'propios') {
    const mio = (x: number | null) => x === u.id || (antes !== null && x === antes.captadorId);
    if (captadorId !== null && !mio(captadorId)) throw new ErrorApp(403, 'captador_ajeno', 'Solo podés cargar como captador a vos mismo.');
    captadorId ??= u.id;
  }

  const amenities = await repo.amenitiesValidos(ex, [...new Set(d.amenities)], antes?.amenities ?? []);
  return { ...d, captadorId, amenities };
}

async function coordenadas(ex: Ejecutor, ubicacionId: number): Promise<{ lat: number; lon: number }> {
  const c = await repo.centroDe(ex, ubicacionId);
  if (!c) throw new ErrorApp(400, 'ubicacion_sin_mapa', 'Esa ubicación no tiene posición en el mapa. Elegí la localidad o el partido.');
  return c;
}

// ── Alta ──────────────────────────────────────────────────────────────────────

export async function crear(u: Usuario, datos: DatosPropiedad, ip: string | null): Promise<{ id: number; codigo: string }> {
  exigir(u, 'propiedades.crear');
  return enTransaccion((cx) => crearEn(cx, u, datos, ip, 'backoffice'));
}

/**
 * Alta dentro de una transacción ya abierta (la usa también la importación, una fila por transacción).
 * Valida igual que el alta manual; la importación puede dejarla activa de entrada.
 */
export async function crearEn(
  cx: Ejecutor,
  u: Usuario,
  datos: DatosPropiedad,
  ip: string | null,
  origen: 'backoffice' | 'importacion',
  estado: 'borrador' | 'activa' = 'borrador',
): Promise<{ id: number; codigo: string }> {
  const d = await validar(cx, u, datos, null, 'propiedades.crear');
  // Sin permiso de publicación, cada operación queda lista para mostrarse cuando alguien la apruebe.
  if (!tienePermiso(u, 'propiedades.publicar')) {
    if (estado === 'activa') throw prohibido();
    d.operaciones = d.operaciones.map((o) => ({ ...o, publicada: true }));
  }
  const centro = await coordenadas(cx, d.ubicacionId);
  const id = await repo.crear(cx, d, { ...centro, latPublica: centro.lat, lonPublica: centro.lon, confirmadas: false, sucursalId: await repo.sucursalDe(cx, u.id), creadoPor: u.id, origen });
  const codigo = codigoPara(id);
  await repo.fijarCodigo(cx, id, codigo);
  const pub = puntoPublico(id, centro.lat, centro.lon, d.ubicacionPublica, centro);
  await repo.fijarCoordenadas(cx, id, { ...centro, latPublica: pub.lat, lonPublica: pub.lon, confirmadas: false });
  for (const o of d.operaciones) {
    const opId = await repo.guardarOperacion(cx, id, o);
    if (o.precio !== null) await repo.registrarPrecio(cx, { operacionId: opId, anterior: null, nuevo: o.precio, monedaAnterior: null, monedaNueva: o.moneda, usuarioId: u.id });
  }
  await repo.fijarAmenities(cx, id, d.amenities);
  await repo.registrarEstado(cx, { propiedadId: id, anterior: null, nuevo: 'borrador', motivoId: null, comentario: origen === 'importacion' ? 'Importada' : null, usuarioId: u.id });
  if (estado === 'activa') {
    await repo.cambiarEstado(cx, id, 'activa', true);
    await repo.registrarEstado(cx, { propiedadId: id, anterior: 'borrador', nuevo: 'activa', motivoId: null, comentario: 'Publicada al importar', usuarioId: u.id });
    await programarMatching(cx, id, 'publicacion');
  }
  await auditoria.registrar(cx, { usuarioId: u.id, accion: origen === 'importacion' ? 'propiedades.importada' : 'propiedades.creada', entidad: 'propiedades', entidadId: id, despues: { codigo, estado, ...d }, ip });
  return { id, codigo };
}

// ── Edición ───────────────────────────────────────────────────────────────────

export async function editar(u: Usuario, id: number, datos: DatosPropiedad, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await acceso(cx, u, id, 'propiedades.editar');
    const antes = await repo.porId(cx, id, true);
    if (!antes) throw noExiste();
    const d = await validar(cx, u, datos, antes, 'propiedades.editar');
    const publica = tienePermiso(u, 'propiedades.publicar');
    const puedePrecio = tienePermiso(u, 'propiedades.precio') && cubre(await alcance(cx, u, 'propiedades.precio'), (await repo.duenos(cx, id))!);

    // Operaciones: precio y moneda cambian solo con permiso; cada cambio va al historial.
    const previas = (await repo.operaciones(cx, [id])).get(id) ?? [];
    let bajoPrecio = false;
    for (const o of d.operaciones) {
      const p = previas.find((x) => x.operacion === o.operacion);
      const cambioPrecio = p ? p.precio !== o.precio || p.moneda !== o.moneda : o.precio !== null;
      if (cambioPrecio && !puedePrecio) throw new ErrorApp(403, 'sin_permiso_precio', 'No tenés permiso para cambiar precios. Pedíselo a quien administra la cartera.');
      const final = { ...o, publicada: publica ? o.publicada : (p?.publicada ?? true) };
      const opId = await repo.guardarOperacion(cx, id, final);
      if (p && p.precio !== null && o.precio !== null && p.moneda === o.moneda && Number(o.precio) < Number(p.precio)) bajoPrecio = true;
      if (cambioPrecio) {
        await repo.registrarPrecio(cx, { operacionId: opId, anterior: p?.precio ?? null, nuevo: o.precio, monedaAnterior: p?.moneda ?? null, monedaNueva: o.moneda, usuarioId: u.id });
      }
    }
    for (const p of previas.filter((x) => !d.operaciones.some((o) => o.operacion === x.operacion))) {
      if (p.precio !== null && !puedePrecio) throw new ErrorApp(403, 'sin_permiso_precio', 'No tenés permiso para quitar una operación con precio.');
      await repo.quitarOperacion(cx, p.id);
    }

    await repo.editar(cx, id, d);
    await repo.fijarAmenities(cx, id, d.amenities);

    // Sin pin confirmado, la posición sigue a la ubicación elegida; el punto público se rehace siempre.
    const centroZona = await coordenadas(cx, d.ubicacionId);
    const exacto = antes.coordenadasConfirmadas ? { lat: antes.lat, lon: antes.lon } : centroZona;
    const pub = puntoPublico(id, exacto.lat, exacto.lon, d.ubicacionPublica, centroZona);
    await repo.fijarCoordenadas(cx, id, { ...exacto, latPublica: pub.lat, lonPublica: pub.lon, confirmadas: antes.coordenadasConfirmadas });

    const { id: _i, codigo, estado, tipo, ubicacion, captador, responsable, creadoEn, actualizadoEn, publicadaEn, origen, sucursalId, lat, lon, coordenadasConfirmadas, ...previo } = antes;
    // Publicada: se vuelve a cruzar con las búsquedas (si bajó el precio, se avisa también a quienes ya coincidían).
    if ((ESTADOS_PORTAL as readonly string[]).includes(antes.estado)) await programarMatching(cx, id, bajoPrecio ? 'baja_precio' : 'recalculo');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.editada', entidad: 'propiedades', entidadId: id, antes: previo, despues: d, ip });
  });
}

/** Pin exacto en el mapa (lo usa el mapa del bloque 5 y la app del agente). */
export async function ubicar(u: Usuario, id: number, c: { lat: number; lon: number }, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await acceso(cx, u, id, 'propiedades.editar');
    const p = await repo.porId(cx, id, true);
    if (!p) throw noExiste();
    const centroZona = await coordenadas(cx, p.ubicacionId);
    const pub = puntoPublico(id, c.lat, c.lon, p.ubicacionPublica, centroZona);
    await repo.fijarCoordenadas(cx, id, { ...c, latPublica: pub.lat, lonPublica: pub.lon, confirmadas: true });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.ubicada', entidad: 'propiedades', entidadId: id, antes: { lat: p.lat, lon: p.lon }, despues: c, ip });
  });
}

// ── Estados ───────────────────────────────────────────────────────────────────

export async function cambiarEstado(u: Usuario, id: number, d: { estado: EstadoPropiedad; motivoId: number | null; comentario: string | null }, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await acceso(cx, u, id, 'propiedades.editar');
    const p = await repo.porId(cx, id, true);
    if (!p) throw noExiste();
    if (!TRANSICIONES[p.estado].includes(d.estado)) {
      throw new ErrorApp(400, 'transicion_invalida', `Una propiedad ${NOMBRE_ESTADO[p.estado].toLowerCase()} no puede pasar a ${NOMBRE_ESTADO[d.estado].toLowerCase()}.`);
    }
    let motivoId: number | null = null;
    if (d.estado === 'baja') {
      exigir(u, 'propiedades.baja');
      await acceso(cx, u, id, 'propiedades.baja');
      if (!d.motivoId || !(await repo.motivoDeBaja(cx, d.motivoId))) throw new ErrorApp(400, 'motivo_requerido', 'Elegí el motivo de la baja.');
      motivoId = d.motivoId;
    }
    const publica = pidePublicar(p.estado, d.estado);
    if (publica) {
      exigir(u, 'propiedades.publicar');
      await acceso(cx, u, id, 'propiedades.publicar');
    }
    await repo.cambiarEstado(cx, id, d.estado, publica);
    await repo.registrarEstado(cx, { propiedadId: id, anterior: p.estado, nuevo: d.estado, motivoId, comentario: d.comentario, usuarioId: u.id });
    const visible = (e: EstadoPropiedad) => (ESTADOS_PORTAL as readonly string[]).includes(e);
    if (visible(d.estado) && !visible(p.estado)) await programarMatching(cx, id, 'publicacion');
    // Primera publicación: aviso a los dueños que la siguen desde su cuenta.
    if (publica && d.estado === 'activa' && !p.publicadaEn) await avisarPublicacion(cx, id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.estado', entidad: 'propiedades', entidadId: id, antes: { estado: p.estado }, despues: { estado: d.estado, motivoId, comentario: d.comentario }, ip });
  });
}

// ── Duplicar ──────────────────────────────────────────────────────────────────

/**
 * Copia de una propiedad como borrador nuevo (otra unidad del mismo edificio, la misma casa en
 * alquiler y en venta…): datos, operaciones con precio, amenities, pin del mapa y titulares.
 * No se copian fotos, llaves, autorizaciones ni historial: son de la propiedad original.
 */
export async function duplicar(u: Usuario, id: number, ip: string | null): Promise<{ id: number; codigo: string }> {
  exigir(u, 'propiedades.crear');
  return enTransaccion(async (cx) => {
    await acceso(cx, u, id);
    const o = await repo.porId(cx, id);
    if (!o) throw noExiste();
    const propios = (await alcance(cx, u, 'propiedades.crear')).tipo === 'propios';
    const { id: _i, codigo: _c, estado: _e, origen: _o, tipo: _t, ubicacion: _u, sucursalId: _s, lat, lon, coordenadasConfirmadas, captador: _ca, responsable: _r, creadoEn: _cr, actualizadoEn: _a, publicadaEn: _p, ...datos } = o;
    const copia: DatosPropiedad = {
      ...datos,
      titulo: datos.titulo ? `${datos.titulo} (copia)`.slice(0, LARGOS_PROPIEDAD.titulo) : null,
      // Quien solo ve lo propio queda como captador de la copia.
      captadorId: propios ? u.id : datos.captadorId,
      responsableId: propios ? null : datos.responsableId,
    };
    const nueva = await crearEn(cx, u, copia, ip, 'backoffice');
    if (coordenadasConfirmadas) {
      const centroZona = await coordenadas(cx, datos.ubicacionId);
      const pub = puntoPublico(nueva.id, lat, lon, datos.ubicacionPublica, centroZona);
      await repo.fijarCoordenadas(cx, nueva.id, { lat, lon, latPublica: pub.lat, lonPublica: pub.lon, confirmadas: true });
    }
    await repo.copiarTitulares(cx, id, nueva.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.duplicada', entidad: 'propiedades', entidadId: nueva.id, despues: { origenId: id, origenCodigo: o.codigo, codigo: nueva.codigo }, ip });
    return nueva;
  });
}

// ── Responsable y acciones masivas ────────────────────────────────────────────

export async function asignarResponsable(u: Usuario, id: number, responsableId: number | null, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await acceso(cx, u, id, 'propiedades.editar');
    const d = (await repo.duenos(cx, id))!;
    if (d.responsableId === responsableId) return;
    if (responsableId !== null && !(await repo.esAgente(cx, responsableId))) throw new ErrorApp(400, 'responsable_invalido', 'El responsable tiene que ser alguien del equipo con acceso a propiedades.');
    if ((await alcance(cx, u, 'propiedades.editar')).tipo === 'propios' && responsableId !== null && responsableId !== u.id) {
      throw new ErrorApp(403, 'responsable_ajeno', 'Solo podés quedar vos como responsable.');
    }
    await repo.fijarResponsable(cx, id, responsableId);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propiedades.responsable', entidad: 'propiedades', entidadId: id, antes: { responsableId: d.responsableId }, despues: { responsableId }, ip });
  });
}

export type AccionMasiva = { accion: 'estado'; estado: EstadoPropiedad; motivoId: number | null; comentario: string | null } | { accion: 'responsable'; responsableId: number | null };

/**
 * La misma acción sobre varias propiedades. Cada una se procesa por separado, con las mismas reglas y
 * permisos que de a una: las que no se pueden cambiar se informan con el motivo y el resto sigue.
 */
export async function accionMasiva(u: Usuario, ids: number[], a: AccionMasiva, ip: string | null): Promise<{ hechas: number; errores: { id: number; codigo: string; mensaje: string }[] }> {
  exigir(u, 'propiedades.editar');
  const unicos = [...new Set(ids)];
  const nombres = await repo.codigos(pool(), unicos);
  const errores: { id: number; codigo: string; mensaje: string }[] = [];
  let hechas = 0;
  for (const id of unicos) {
    try {
      if (a.accion === 'estado') {
        const actual = (await repo.porId(pool(), id))?.estado;
        if (actual === a.estado) throw new ErrorApp(409, 'mismo_estado', `Ya está ${NOMBRE_ESTADO[a.estado].toLowerCase()}.`);
        await cambiarEstado(u, id, { estado: a.estado, motivoId: a.motivoId, comentario: a.comentario }, ip);
      } else {
        await asignarResponsable(u, id, a.responsableId, ip);
      }
      hechas++;
    } catch (e) {
      if (!(e instanceof ErrorApp)) throw e;
      errores.push({ id, codigo: nombres.get(id) ?? `#${id}`, mensaje: e.estado === 404 ? 'No la encontramos o no la podés ver.' : e.estado === 403 && e.codigo === 'prohibido' ? 'No tenés permiso para cambiarla.' : e.message });
    }
  }
  return { hechas, errores };
}
