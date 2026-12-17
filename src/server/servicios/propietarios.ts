import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { PERIODO_POR_DEFECTO, codigoPara, precioTexto, puntoPublico, type DatosPropiedad } from '@/dominio/propiedades';
import { MAX_DOCUMENTO, MAX_DOCUMENTOS, type OpcionesAlta, claveDireccion, nombreDocumento, tipoDeArchivo, type AltaDueno, type TipoDocumento } from '@/dominio/propietarios';
import { rutaSegura } from '../archivos';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as maestros from '../repos/maestros';
import * as propiedades from '../repos/propiedades';
import * as repo from '../repos/propietarios';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import type { Contexto } from './auth';
import { encolarCorreo } from './correo';
import { procesarConsulta } from './crm';
import { ErrorApp } from './errores';
import { rendimientoDe, type Rendimiento } from './estadisticas';
import { tienePermiso } from './permisos';
import { darAccesoPropietario, urlDelSitio, type CuentaPortal } from './portal';
import { exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// Portal de propietarios (PLAN.md M2). El dueño entra con su cuenta del sitio y ve solo las
// propiedades de las que es titular: estado, estadísticas, visitas con la devolución que escribió el
// agente (nunca quién visitó) y documentos. Puede cargar una propiedad nueva, que entra a revisión.

const SUBCARPETA = 'documentos';
/** Propiedades cargadas por el dueño que pueden esperar revisión a la vez (contra cargas en serie). */
export const MAX_PENDIENTES_DUENO = 3;

const noEsTuya = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad entre las tuyas.');

// ── Tablero ───────────────────────────────────────────────────────────────────

export async function misPropiedades(c: CuentaPortal): Promise<repo.PropiedadDueno[]> {
  return repo.propiedadesDe(pool(), c.personaId);
}

export interface DetalleDueno {
  propiedad: repo.PropiedadDueno;
  rendimiento: Rendimiento | null;
  visitas: repo.VisitaDueno[];
  documentos: DocumentoPublico[];
}

export type DocumentoPublico = Omit<repo.Documento, 'archivo' | 'cuentaId'> & { propio: boolean };

const publico = (d: repo.Documento, cuentaId: number | null): DocumentoPublico => {
  const { archivo: _a, cuentaId: deCuenta, ...resto } = d;
  return { ...resto, propio: cuentaId !== null && deCuenta === cuentaId };
};

export async function detalle(c: CuentaPortal, codigo: string, ahora = new Date()): Promise<DetalleDueno> {
  const db = pool();
  const p = await repo.propiedadDe(db, c.personaId, codigo);
  if (!p) throw noEsTuya();
  // Las estadísticas solo tienen sentido desde que se publicó por primera vez.
  const [rendimiento, visitas, docs] = await Promise.all([p.publicadaEn ? rendimientoDe(p.id, ahora) : null, repo.visitas(db, p.id), repo.documentos(db, p.id)]);
  return { propiedad: p, rendimiento, visitas, documentos: docs.map((d) => publico(d, c.id)) };
}

// ── Alta desde el sitio ──────────────────────────────────────────────────────

/**
 * "Publicá tu propiedad": crea la propiedad a revisar (pendiente de revisión si propone precio, de
 * tasación si pide que la tasemos), lo deja como titular, abre la oportunidad de captación con su
 * responsable y avisa al equipo. Nunca se publica sola.
 */
export async function altaPropia(c: CuentaPortal, d: AltaDueno, ctx: Contexto): Promise<{ codigo: string }> {
  return enTransaccion(async (cx) => {
    if ((await repo.pendientesDe(cx, c.id)) >= MAX_PENDIENTES_DUENO) {
      throw new ErrorApp(429, 'muchas_pendientes', `Ya tenés ${MAX_PENDIENTES_DUENO} propiedades esperando revisión. Te avisamos apenas las revisemos.`);
    }
    if (!(await propiedades.tipoActivo(cx, d.tipoId))) throw new ErrorApp(400, 'tipo_invalido', 'Elegí el tipo de propiedad de la lista.');
    const ub = await propiedades.ubicacionParaPropiedad(cx, d.ubicacionId);
    if (!ub || !ub.activa || ub.tipo === 'provincia') throw new ErrorApp(400, 'ubicacion_invalida', 'Elegí el barrio o la localidad de la lista.');
    const centro = await propiedades.centroDe(cx, d.ubicacionId);
    if (!centro) throw new ErrorApp(400, 'ubicacion_sin_mapa', 'Esa ubicación no tiene posición en el mapa. Elegí la localidad.');

    const datos: DatosPropiedad = {
      tipoId: d.tipoId,
      ubicacionId: d.ubicacionId,
      titulo: null,
      descripcion: d.descripcion,
      calle: d.calle,
      altura: d.altura,
      piso: d.piso,
      depto: d.depto,
      entreCalles: null,
      codigoPostal: null,
      ubicacionPublica: 'aproximada',
      ambientes: d.ambientes,
      dormitorios: d.dormitorios,
      banos: d.banos,
      toilettes: null,
      cocheras: d.cocheras,
      supTotal: d.supTotal,
      supCubierta: d.supCubierta,
      supSemicubierta: null,
      supTerreno: null,
      aEstrenar: false,
      antiguedad: d.antiguedad,
      disposicion: null,
      orientacion: null,
      conservacion: null,
      expensas: d.expensas,
      expensasExtra: null,
      monedaExpensas: d.expensas !== null ? 'ARS' : null,
      captadorId: null,
      responsableId: null,
      destacada: false,
      videoUrl: null,
      tour360Url: null,
      operaciones: [
        {
          operacion: d.operacion,
          precio: d.preferencia === 'propio' ? d.precio : null,
          moneda: d.moneda,
          precioVisible: true,
          periodo: PERIODO_POR_DEFECTO[d.operacion],
          publicada: true,
          condiciones: null,
        },
      ],
      amenities: await propiedades.amenitiesValidos(cx, [...new Set(d.amenities)], []),
    };

    const sucursal = await repo.sucursalDe(cx, null);
    const id = await propiedades.crear(cx, datos, { ...centro, latPublica: centro.lat, lonPublica: centro.lon, confirmadas: false, sucursalId: sucursal, creadoPor: null, origen: 'portal_propietario' });
    const codigo = codigoPara(id);
    await propiedades.fijarCodigo(cx, id, codigo);
    const pub = puntoPublico(id, centro.lat, centro.lon, 'aproximada', centro);
    await propiedades.fijarCoordenadas(cx, id, { ...centro, latPublica: pub.lat, lonPublica: pub.lon, confirmadas: false });
    const op = datos.operaciones[0]!;
    const opId = await propiedades.guardarOperacion(cx, id, op);
    if (op.precio !== null) await propiedades.registrarPrecio(cx, { operacionId: opId, anterior: null, nuevo: op.precio, monedaAnterior: null, monedaNueva: op.moneda, usuarioId: null });
    await propiedades.fijarAmenities(cx, id, datos.amenities);
    const estado = d.preferencia === 'tasar' ? 'pendiente_tasacion' : 'pendiente_revision';
    await propiedades.registrarEstado(cx, { propiedadId: id, anterior: null, nuevo: 'borrador', motivoId: null, comentario: 'Cargada por el propietario desde el sitio', usuarioId: null });
    await propiedades.cambiarEstado(cx, id, estado, false);
    await propiedades.registrarEstado(cx, { propiedadId: id, anterior: 'borrador', nuevo: estado, motivoId: null, comentario: null, usuarioId: null });
    await repo.vincularCuenta(cx, id, c.id);
    await repo.agregarTitular(cx, id, c.personaId);

    // Posible duplicado: la misma dirección ya cargada en esa zona. No se frena; se avisa al equipo.
    const clave = claveDireccion(d);
    const iguales = (await repo.direccionesEn(cx, d.ubicacionId)).filter((x) => x.codigo !== codigo && claveDireccion(x) === clave).map((x) => x.codigo);
    const tipo = (await propiedades.tipoActivo(cx, d.tipoId))!.nombre;
    const precio = d.preferencia === 'tasar' ? 'Pide que se la tasemos.' : `Propone ${precioTexto({ precio: d.precio, moneda: d.moneda, periodo: PERIODO_POR_DEFECTO[d.operacion], precioVisible: true })}.`;
    const mensaje = [
      `Cargó ${tipo.toLowerCase()} en ${d.calle} ${d.altura} desde el sitio (${codigo}) para ${d.operacion === 'venta' ? 'vender' : 'alquilar'}. ${precio}`,
      iguales.length ? `Ojo: ya hay ${iguales.length === 1 ? 'otra propiedad' : 'otras propiedades'} con esa dirección (${iguales.join(', ')}). Revisá si es la misma.` : null,
      'Revisala y publicala desde su ficha.',
    ]
      .filter(Boolean)
      .join('\n\n');
    const r = await procesarConsulta(cx, {
      persona: { nombre: c.nombre, apellido: null, email: c.email, telefono: d.telefono },
      personaId: c.personaId,
      canal: 'web',
      tipo: 'alta_propietario',
      operacion: d.operacion === 'venta' ? 'venta' : 'alquilar_propiedad',
      propiedadId: id,
      ubicacionId: d.ubicacionId,
      mensaje,
      titulo: `${d.calle} ${d.altura}`,
      utm: { fuente: 'publicar', medio: null, campana: null },
      cuentaId: c.id,
      ip: ctx.ip,
      agente: ctx.agente,
    });
    if (r.responsableId) await repo.asignarEquipo(cx, id, r.responsableId, await repo.sucursalDe(cx, r.responsableId));
    await auditoria.registrar(cx, {
      usuarioId: null,
      accion: 'propiedades.alta_propietario',
      entidad: 'propiedades',
      entidadId: id,
      despues: { codigo, estado, cuentaId: c.id, duplicados: iguales },
      ip: ctx.ip,
    });
    return { codigo };
  });
}

// ── Acceso desde la ficha (equipo) ───────────────────────────────────────────

export async function invitarTitular(u: Usuario, propiedadId: number, personaId: number, ip: string | null): Promise<'invitada' | 'avisada' | 'reciente'> {
  exigir(u, 'propiedades.editar');
  await exigirAcceso(pool(), u, propiedadId, 'propiedades.editar');
  return enTransaccion(async (cx) => {
    const t = await repo.titularParaInvitar(cx, propiedadId, personaId);
    if (!t) throw new ErrorApp(404, 'no_encontrado', 'Esa persona no es titular de esta propiedad.');
    if (!t.email) throw new ErrorApp(400, 'sin_correo', 'El titular no tiene correo cargado. Agregalo en su ficha y volvé a intentar.');
    const p = await propiedades.porId(cx, propiedadId);
    if (!p) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad.');
    const lugar = [p.calle, p.altura].filter(Boolean).join(' ');
    const resultado = await darAccesoPropietario(cx, {
      personaId,
      email: t.email,
      nombre: t.nombre,
      agente: u.nombre,
      propiedad: lugar ? `la propiedad de ${lugar} (${p.codigo})` : `la propiedad ${p.codigo}`,
    });
    if (resultado !== 'reciente') {
      await auditoria.registrar(cx, { usuarioId: u.id, accion: 'propietarios.acceso', entidad: 'propiedades', entidadId: propiedadId, detalle: { personaId, resultado }, ip });
    }
    return resultado;
  });
}

/** Al publicarse por primera vez, avisa a los titulares que siguen la propiedad desde su cuenta. */
export async function avisarPublicacion(cx: Ejecutor, propiedadId: number): Promise<void> {
  for (const t of await repo.cuentasPropietarias(cx, propiedadId)) {
    await encolarCorreo(cx, {
      plantilla: 'propietario.publicada',
      destinatario: t.email,
      personaId: t.personaId,
      entidad: 'cuenta_portal',
      entidadId: t.cuentaId,
      variables: { nombre: t.nombre, propiedad: t.propiedad, enlace: urlDelSitio(`/mi-cuenta/propiedades/${t.codigo}`) },
    });
  }
}

// ── Documentos privados ──────────────────────────────────────────────────────

type Quien = { cuenta: CuentaPortal } | { usuario: Usuario };

async function propiedadDeQuien(ex: Ejecutor, q: Quien, propiedadId: number, editar: boolean): Promise<void> {
  if ('cuenta' in q) {
    if (!(await repo.esTitular(ex, q.cuenta.personaId, propiedadId))) throw noEsTuya();
    return;
  }
  exigir(q.usuario, 'propiedades.documentos');
  if (editar) exigir(q.usuario, 'propiedades.editar');
  await exigirAcceso(ex, q.usuario, propiedadId, editar ? 'propiedades.editar' : 'propiedades.documentos');
}

/** ¿La cuenta es titular de la propiedad? (sus propias vistas no cuentan en las estadísticas). */
export const esDuenoDe = (c: CuentaPortal, propiedadId: number) => repo.esTitular(pool(), c.personaId, propiedadId);

/** Id de la propiedad de un dueño a partir del código de su URL. */
export async function idDeMiPropiedad(c: CuentaPortal, codigo: string): Promise<number> {
  const p = await repo.propiedadDe(pool(), c.personaId, codigo);
  if (!p) throw noEsTuya();
  return p.id;
}

export async function documentosEquipo(u: Usuario, propiedadId: number): Promise<{ documentos: DocumentoPublico[]; puedeSubir: boolean }> {
  const db = pool();
  await propiedadDeQuien(db, { usuario: u }, propiedadId, false);
  const puedeSubir = tienePermiso(u, 'propiedades.editar') && (await exigirAcceso(db, u, propiedadId, 'propiedades.editar').then(() => true, () => false));
  return { documentos: (await repo.documentos(db, propiedadId)).map((d) => publico(d, null)), puedeSubir };
}

export async function subirDocumento(q: Quien, propiedadId: number, d: { tipo: TipoDocumento; nombre: string; datos: Buffer }, ip: string | null): Promise<DocumentoPublico> {
  if (d.datos.length > MAX_DOCUMENTO) throw new ErrorApp(413, 'archivo_grande', 'El archivo supera los 15 MB. Escanealo con menos resolución.');
  const tipo = tipoDeArchivo(d.datos);
  if (!tipo) throw new ErrorApp(400, 'tipo_archivo', 'Subí un PDF o una foto (JPG, PNG o WebP).');
  const db = pool();
  await propiedadDeQuien(db, q, propiedadId, true);
  if ((await repo.contarDocumentos(db, propiedadId)) >= MAX_DOCUMENTOS) throw new ErrorApp(409, 'demasiados', `La propiedad ya tiene ${MAX_DOCUMENTOS} documentos. Borrá alguno para subir otro.`);

  const relativa = path.posix.join(SUBCARPETA, String(propiedadId), `${randomUUID()}.${tipo.extension}`);
  const destino = rutaSegura(SUBCARPETA, relativa);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, d.datos, { flag: 'wx' });
  try {
    const id = await enTransaccion(async (cx) => {
      await propiedadDeQuien(cx, q, propiedadId, true);
      const id = await repo.crearDocumento(cx, {
        propiedadId,
        tipo: d.tipo,
        nombre: nombreDocumento(d.nombre),
        archivo: relativa,
        tamano: d.datos.length,
        mime: tipo.mime,
        sha256: createHash('sha256').update(d.datos).digest('hex'),
        usuarioId: 'usuario' in q ? q.usuario.id : null,
        cuentaId: 'cuenta' in q ? q.cuenta.id : null,
      });
      await auditoria.registrar(cx, {
        usuarioId: 'usuario' in q ? q.usuario.id : null,
        accion: 'propiedades.documento_subido',
        entidad: 'propiedades',
        entidadId: propiedadId,
        detalle: { documentoId: id, tipo: d.tipo, bytes: d.datos.length, cuentaId: 'cuenta' in q ? q.cuenta.id : null },
        ip,
      });
      return id;
    });
    return publico((await repo.documento(db, propiedadId, id))!, 'cuenta' in q ? q.cuenta.id : null);
  } catch (e) {
    await rm(destino, { force: true });
    throw e;
  }
}

export async function leerDocumento(q: Quien, propiedadId: number, id: number): Promise<{ contenido: Buffer; nombre: string; mime: string }> {
  const db = pool();
  await propiedadDeQuien(db, q, propiedadId, false);
  const d = await repo.documento(db, propiedadId, id);
  if (!d) throw new ErrorApp(404, 'no_encontrado', 'No encontramos ese documento.');
  try {
    return { contenido: await readFile(rutaSegura(SUBCARPETA, d.archivo)), nombre: d.nombre, mime: d.mime };
  } catch {
    throw new ErrorApp(404, 'sin_archivo', 'No encontramos el archivo de ese documento.');
  }
}

/** Borrado lógico. El dueño solo borra lo que subió él; el equipo, cualquiera. El archivo queda (auditoría). */
export async function borrarDocumento(q: Quien, propiedadId: number, id: number, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    await propiedadDeQuien(cx, q, propiedadId, true);
    const d = await repo.documento(cx, propiedadId, id);
    if (!d) throw new ErrorApp(404, 'no_encontrado', 'No encontramos ese documento.');
    if ('cuenta' in q && d.cuentaId !== q.cuenta.id) throw new ErrorApp(403, 'no_propio', 'Solo podés borrar los documentos que subiste vos. Para los demás, hablá con tu agente.');
    await repo.borrarDocumento(cx, id);
    await auditoria.registrar(cx, {
      usuarioId: 'usuario' in q ? q.usuario.id : null,
      accion: 'propiedades.documento_borrado',
      entidad: 'propiedades',
      entidadId: propiedadId,
      antes: { documentoId: id, tipo: d.tipo, nombre: d.nombre },
      detalle: 'cuenta' in q ? { cuentaId: q.cuenta.id } : undefined,
      ip,
    });
  });
}

// ── Opciones del asistente ───────────────────────────────────────────────────

/** Tipos activos y las comodidades que se usan como filtro en el buscador (las que más importan). */
export async function opcionesAlta(): Promise<OpcionesAlta> {
  const db = pool();
  const [tipos, amenities] = await Promise.all([maestros.tipos(db), maestros.amenities(db)]);
  return {
    tipos: tipos.filter((t) => t.activo).map((t) => ({ id: t.id, nombre: t.nombre, usaAmbientes: t.usaAmbientes })),
    amenities: amenities.filter((a) => a.activo && a.esFiltro).map((a) => ({ id: a.id, nombre: a.nombre })),
  };
}
