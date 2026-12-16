import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AVISOS_AUTORIZACION, diaSiguiente, diasEntre, fechaCorta, tramoDeAviso, type Autorizacion } from '@/dominio/autorizaciones';
import { enArgentina } from '@/dominio/cotizaciones';
import { NOMBRE_OPERACION } from '@/dominio/propiedades';
import { rutaSegura } from '../archivos';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/autorizaciones';
import { crearTarea } from '../repos/crm';
import { notificar } from '../repos/llaves';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import { tienePermiso } from './permisos';
import { exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// Autorizaciones firmadas por el propietario (PLAN.md M3). Se cargan desde la ficha de la propiedad
// y su PDF (documentación privada: verlo y subirlo pide propiedades.documentos); no puede haber dos vigentes superpuestas para la misma operación. El worker avisa a
// 30, 15 y 5 días del vencimiento (campana y, en el primer aviso, una tarea) y al vencer la marca vencida.

const SUBCARPETA = 'autorizaciones';
const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa autorización.');
export const hoyArgentina = () => enArgentina(new Date()).fecha;

export async function deLaPropiedad(u: Usuario, propiedadId: number): Promise<{ autorizaciones: Autorizacion[]; puedeEditar: boolean; puedeDocumentos: boolean; hoy: string }> {
  exigir(u, 'propiedades.ver');
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  const puedeEditar = tienePermiso(u, 'propiedades.editar') && (await exigirAcceso(db, u, propiedadId, 'propiedades.editar').then(() => true, () => false));
  const puedeDocumentos = tienePermiso(u, 'propiedades.documentos') && (await exigirAcceso(db, u, propiedadId, 'propiedades.documentos').then(() => true, () => false));
  return { autorizaciones: await repo.deLaPropiedad(db, propiedadId), puedeEditar, puedeDocumentos, hoy: hoyArgentina() };
}

async function conAcceso(cx: Parameters<typeof repo.porId>[0], u: Usuario, propiedadId: number, id: number, permiso?: 'propiedades.editar' | 'propiedades.documentos') {
  exigir(u, permiso ?? 'propiedades.ver');
  await exigirAcceso(cx, u, propiedadId, permiso);
  const a = await repo.porId(cx, id, permiso === 'propiedades.editar');
  if (!a || a.propiedadId !== propiedadId) throw noExiste();
  return a;
}

async function revisar(cx: Parameters<typeof repo.superpuesta>[0], propiedadId: number, d: repo.DatosAut, salvo: number | null) {
  const otra = await repo.superpuesta(cx, propiedadId, d, salvo);
  if (otra) throw new ErrorApp(409, 'superpuesta', `Ya hay una autorización vigente de ${NOMBRE_OPERACION[d.operacion].toLowerCase()} hasta el ${otra}. Renovala o revocala en lugar de cargar otra.`);
}

export async function crear(u: Usuario, propiedadId: number, d: repo.DatosAut, ip: string | null): Promise<{ id: number }> {
  exigir(u, 'propiedades.editar');
  return enTransaccion(async (cx) => {
    await exigirAcceso(cx, u, propiedadId, 'propiedades.editar');
    await revisar(cx, propiedadId, d, null);
    const id = await repo.crear(cx, propiedadId, d, u.id);
    // Cargada ya vencida (por ejemplo, para dejar registro de una anterior): queda vencida.
    if (d.hasta < hoyArgentina()) await repo.cambiarEstado(cx, id, 'vencida');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'autorizaciones.creada', entidad: 'propiedades', entidadId: propiedadId, despues: { id, ...d }, ip });
    return { id };
  });
}

/** Corrige una autorización vigente (por ejemplo, la fecha mal cargada). Los avisos vuelven a empezar. */
export async function editar(u: Usuario, propiedadId: number, id: number, d: repo.DatosAut, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const a = await conAcceso(cx, u, propiedadId, id, 'propiedades.editar');
    if (a.estado !== 'vigente') throw new ErrorApp(409, 'no_vigente', 'Solo se corrige una autorización vigente.');
    await revisar(cx, propiedadId, d, id);
    await repo.editar(cx, id, d);
    if (d.hasta < hoyArgentina()) await repo.cambiarEstado(cx, id, 'vencida');
    const { archivo: _a, ...antes } = a;
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'autorizaciones.editada', entidad: 'propiedades', entidadId: propiedadId, antes, despues: { id, ...d }, ip });
  });
}

/**
 * Renovación: la autorización (vigente o vencida) queda "renovada" y se crea otra desde el día
 * siguiente a su fin, con la nueva fecha de vencimiento y los mismos honorarios salvo que cambien.
 */
export async function renovar(u: Usuario, propiedadId: number, id: number, d: { hasta: string; honorariosPct: number | null; honorariosMonto: number | null; honorariosMoneda: repo.DatosAut['honorariosMoneda'] }, ip: string | null): Promise<{ id: number }> {
  return enTransaccion(async (cx) => {
    const a = await conAcceso(cx, u, propiedadId, id, 'propiedades.editar');
    if (a.estado !== 'vigente' && a.estado !== 'vencida') throw new ErrorApp(409, 'no_renovable', 'Esta autorización ya fue renovada o revocada.');
    const desde = a.estado === 'vigente' ? diaSiguiente(a.hasta) : hoyArgentina();
    if (d.hasta <= desde) throw new ErrorApp(400, 'fecha_invalida', `La nueva fecha de vencimiento tiene que ser posterior al ${fechaCorta(desde)}.`);
    await repo.cambiarEstado(cx, id, 'renovada');
    const nueva: repo.DatosAut = { operacion: a.operacion, exclusiva: a.exclusiva, desde, hasta: d.hasta, honorariosPct: d.honorariosPct, honorariosMonto: d.honorariosMonto, honorariosMoneda: d.honorariosMoneda };
    await revisar(cx, propiedadId, nueva, null);
    const nuevaId = await repo.crear(cx, propiedadId, nueva, u.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'autorizaciones.renovada', entidad: 'propiedades', entidadId: propiedadId, antes: { id, hasta: a.hasta }, despues: { id: nuevaId, ...nueva }, ip });
    return { id: nuevaId };
  });
}

export async function revocar(u: Usuario, propiedadId: number, id: number, ip: string | null): Promise<void> {
  await enTransaccion(async (cx) => {
    const a = await conAcceso(cx, u, propiedadId, id, 'propiedades.editar');
    if (a.estado !== 'vigente') throw new ErrorApp(409, 'no_vigente', 'Solo se revoca una autorización vigente.');
    await repo.cambiarEstado(cx, id, 'revocada');
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'autorizaciones.revocada', entidad: 'propiedades', entidadId: propiedadId, antes: { id, estado: a.estado }, ip });
  });
}

// ── PDF firmado ───────────────────────────────────────────────────────────────

export async function subirPdf(u: Usuario, propiedadId: number, id: number, datos: Buffer, ip: string | null): Promise<void> {
  if (datos.subarray(0, 5).toString('latin1') !== '%PDF-') throw new ErrorApp(400, 'no_es_pdf', 'El archivo no es un PDF. Escaneá o exportá la autorización firmada en PDF.');
  const db = pool();
  await conAcceso(db, u, propiedadId, id, 'propiedades.documentos');
  const previa = await conAcceso(db, u, propiedadId, id, 'propiedades.editar');
  const relativa = path.posix.join(SUBCARPETA, String(propiedadId), `${id}-${randomUUID()}.pdf`);
  const destino = rutaSegura(SUBCARPETA, relativa);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, datos, { flag: 'wx' });
  try {
    await enTransaccion(async (cx) => {
      await conAcceso(cx, u, propiedadId, id, 'propiedades.editar');
      await repo.fijarArchivo(cx, id, relativa);
      await auditoria.registrar(cx, { usuarioId: u.id, accion: 'autorizaciones.pdf', entidad: 'propiedades', entidadId: propiedadId, despues: { id, reemplaza: previa.archivo !== null }, ip });
    });
  } catch (e) {
    await rm(destino, { force: true });
    throw e;
  }
  // El anterior se borra recién cuando el nuevo quedó registrado.
  if (previa.archivo) await rm(rutaSegura(SUBCARPETA, previa.archivo), { force: true });
}

export async function leerPdf(u: Usuario, propiedadId: number, id: number): Promise<{ contenido: Buffer; nombre: string }> {
  const a = await conAcceso(pool(), u, propiedadId, id, 'propiedades.documentos');
  if (!a.archivo) throw new ErrorApp(404, 'sin_archivo', 'Esta autorización no tiene el PDF cargado.');
  try {
    return { contenido: await readFile(rutaSegura(SUBCARPETA, a.archivo)), nombre: `autorizacion-${id}.pdf` };
  } catch {
    throw new ErrorApp(404, 'sin_archivo', 'No encontramos el PDF de esta autorización.');
  }
}

// ── Worker ────────────────────────────────────────────────────────────────────

/**
 * Vencimientos: las vigentes que pasaron su fecha quedan vencidas (con aviso) y las que vencen dentro
 * de 30 días avisan una vez por tramo (30, 15 y 5 días). El primer aviso crea además una tarea para
 * el captador (o el responsable). Devuelve cuántos avisos salieron.
 */
export async function avisarVencimientos(hoy = hoyArgentina()): Promise<number> {
  const db = pool();
  let n = 0;
  await enTransaccion(async (cx) => {
    for (const v of await repo.vencer(cx, hoy)) {
      await notificar(cx, v.destinos, {
        tipo: 'autorizacion_vencida',
        titulo: `Venció la autorización de ${NOMBRE_OPERACION[v.operacion].toLowerCase()} de ${v.codigo}`,
        cuerpo: `Venció el ${fechaCorta(v.hasta)}. Renovala con el propietario o revisá si la propiedad sigue publicada.`,
        enlace: `/propiedades/${v.propiedadId}#autorizaciones`,
      });
      n++;
    }
  });
  for (const v of await repo.porVencer(db, hoy, AVISOS_AUTORIZACION[0])) {
    const dias = diasEntre(hoy, v.hasta);
    const tramo = tramoDeAviso(dias);
    if (tramo === null || (v.ultimoAviso !== null && v.ultimoAviso <= tramo)) continue;
    await enTransaccion(async (cx) => {
      if (!(await repo.marcarAviso(cx, v.id, tramo))) return;
      const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
      await notificar(cx, v.destinos, {
        tipo: 'autorizacion_por_vencer',
        titulo: `La autorización de ${v.codigo} vence ${cuando}`,
        cuerpo: `Autorización de ${NOMBRE_OPERACION[v.operacion].toLowerCase()}: vence el ${fechaCorta(v.hasta)}. Hablá con el propietario para renovarla.`,
        enlace: `/propiedades/${v.propiedadId}#autorizaciones`,
      });
      if (v.ultimoAviso === null && v.destinos[0] !== undefined) {
        await crearTarea(cx, {
          titulo: `Renovar la autorización de ${v.codigo}`,
          detalle: `La autorización de ${NOMBRE_OPERACION[v.operacion].toLowerCase()} vence el ${fechaCorta(v.hasta)}.`,
          responsableId: v.destinos[0],
          venceEn: new Date(`${v.hasta}T12:00:00-03:00`),
          prioridad: tramo <= 5 ? 'alta' : 'normal',
          personaId: null,
          oportunidadId: null,
          propiedadId: v.propiedadId,
          origen: 'autorizacion',
          creadoPor: null,
        });
      }
      n++;
    });
  }
  return n;
}
