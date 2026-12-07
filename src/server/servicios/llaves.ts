import 'server-only';
import { MOVIMIENTO_DESDE, NOMBRE_ESTADO_LLAVE, type Llave, type LlaveAfuera, type MovimientoLlave } from '@/dominio/medios';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/llaves';
import * as propiedades from '../repos/propiedades';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import { tienePermiso } from './permisos';
import { alcance, exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// Control de llaves: cada propiedad puede tener uno o más llaveros (número único por sucursal). Cada
// retiro y devolución queda registrado con quién, cuándo y hasta cuándo; si una llave no vuelve en el
// plazo, el worker avisa una vez a quien la retiró y a quien registró el retiro.

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa llave.');

export async function deLaPropiedad(u: Usuario, propiedadId: number): Promise<{ llaves: Llave[]; puedeGestionar: boolean }> {
  exigir(u, 'propiedades.ver');
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  let puedeGestionar = tienePermiso(u, 'llaves.gestionar');
  if (puedeGestionar) puedeGestionar = await exigirAcceso(db, u, propiedadId, 'llaves.gestionar').then(() => true, () => false);
  return { llaves: await repo.deLaPropiedad(db, propiedadId), puedeGestionar };
}

/** Tablero: llaves fuera de la oficina dentro del alcance de la persona, primero las vencidas. */
export async function fueraDeOficina(u: Usuario): Promise<LlaveAfuera[]> {
  exigir(u, 'llaves.gestionar');
  const db = pool();
  return repo.fueraDeOficina(db, await alcance(db, u, 'llaves.gestionar'));
}

async function codigoLibre(sucursalId: number, codigo: string, salvo?: number) {
  const otra = await repo.codigoUsado(pool(), sucursalId, codigo, salvo);
  if (otra) throw new ErrorApp(409, 'codigo_repetido', `El llavero ${codigo} ya está usado (propiedad ${otra}).`);
}

export async function crear(u: Usuario, propiedadId: number, d: { codigo: string; descripcion: string | null }, ip: string | null): Promise<{ id: number }> {
  exigir(u, 'llaves.gestionar');
  const db = pool();
  await exigirAcceso(db, u, propiedadId, 'llaves.gestionar');
  const { sucursalId } = (await propiedades.duenos(db, propiedadId))!;
  await codigoLibre(sucursalId, d.codigo);
  try {
    return await enTransaccion(async (cx) => {
      const id = await repo.crear(cx, { propiedadId, ...d, sucursalId });
      await auditoria.registrar(cx, { usuarioId: u.id, accion: 'llaves.creada', entidad: 'llaves', entidadId: id, despues: { propiedadId, ...d }, ip });
      return { id };
    });
  } catch (e) {
    // Carrera entre dos altas con el mismo número: lo resuelve el índice único.
    if ((e as { code?: string }).code === 'ER_DUP_ENTRY') throw new ErrorApp(409, 'codigo_repetido', `El llavero ${d.codigo} ya está usado.`);
    throw e;
  }
}

async function llaveCon(u: Usuario, llaveId: number) {
  exigir(u, 'llaves.gestionar');
  const db = pool();
  const l = await repo.porId(db, llaveId);
  if (!l) throw noExiste();
  try {
    await exigirAcceso(db, u, l.propiedadId, 'llaves.gestionar');
  } catch (e) {
    if (e instanceof ErrorApp && e.estado === 404) throw noExiste();
    throw e;
  }
  return l;
}

export async function editar(u: Usuario, llaveId: number, d: { codigo: string; descripcion: string | null }, ip: string | null): Promise<void> {
  const l = await llaveCon(u, llaveId);
  await codigoLibre(l.sucursalId, d.codigo, llaveId);
  await enTransaccion(async (cx) => {
    await repo.editar(cx, llaveId, d);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'llaves.editada', entidad: 'llaves', entidadId: llaveId, antes: { codigo: l.codigo }, despues: d, ip });
  });
}

/** Solo se borra un llavero cargado por error (sin movimientos); con historial se registra la entrega al propietario. */
export async function borrar(u: Usuario, llaveId: number, ip: string | null): Promise<void> {
  const l = await llaveCon(u, llaveId);
  await enTransaccion(async (cx) => {
    if ((await repo.movimientos(cx, llaveId)) > 0) {
      throw new ErrorApp(409, 'con_historial', 'Esta llave ya tiene movimientos: no se borra. Si se la devolviste al propietario, registralo como entrega.');
    }
    await repo.borrar(cx, llaveId);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'llaves.borrada', entidad: 'llaves', entidadId: llaveId, antes: { codigo: l.codigo, propiedadId: l.propiedadId }, ip });
  });
}

export async function mover(
  u: Usuario,
  llaveId: number,
  d: { tipo: MovimientoLlave; usuarioId: number | null; tercero: string | null; devolucionPrevista: string | null; comentario: string | null },
  ip: string | null,
): Promise<void> {
  await llaveCon(u, llaveId);
  if (d.usuarioId && !(await propiedades.agentes(pool())).some((a) => a.id === d.usuarioId)) {
    throw new ErrorApp(400, 'usuario_invalido', 'Esa persona no es del equipo o no está activa.');
  }
  const prevista = d.devolucionPrevista ? new Date(d.devolucionPrevista) : null;
  if (prevista && prevista.getTime() < Date.now() - 60_000) throw new ErrorApp(400, 'fecha_pasada', 'La devolución prevista tiene que ser posterior a ahora.');
  await enTransaccion(async (cx) => {
    const l = (await repo.porId(cx, llaveId, true))!;
    const regla = MOVIMIENTO_DESDE[d.tipo];
    if (!regla.desde.includes(l.estado)) {
      throw new ErrorApp(409, 'movimiento_invalido', `La llave está "${NOMBRE_ESTADO_LLAVE[l.estado].toLowerCase()}": ese movimiento no corresponde. Recargá la página.`);
    }
    // Retiro: quién la tiene. En los demás movimientos, la persona es quien la trae o la entrega (opcional).
    const id = await repo.registrar(
      cx,
      { llaveId, tipo: d.tipo, usuarioId: d.usuarioId, tercero: d.tercero, comentario: d.comentario, devolucionPrevista: prevista, registradoPor: u.id },
      regla.hacia,
    );
    await auditoria.registrar(cx, {
      usuarioId: u.id,
      accion: `llaves.${d.tipo}`,
      entidad: 'llaves',
      entidadId: llaveId,
      antes: { estado: l.estado },
      despues: { estado: regla.hacia },
      detalle: { movimientoId: id, usuarioId: d.usuarioId, tercero: d.tercero, devolucionPrevista: d.devolucionPrevista },
      ip,
    });
  });
}

/** Lo llama el worker: un aviso por retiro vencido (a quien la tiene, si es del equipo, y a quien la registró). */
export async function avisarVencidas(): Promise<number> {
  const db = pool();
  let n = 0;
  for (const v of await repo.vencidasSinAviso(db)) {
    await enTransaccion(async (cx) => {
      if (!(await repo.marcarAvisado(cx, v.movimientoId))) return;
      const destinos = [v.usuarioId, v.registradoPor].filter((x): x is number => x !== null);
      await repo.notificar(cx, destinos, {
        tipo: 'llave_vencida',
        titulo: `La llave ${v.llaveCodigo} (${v.propiedadCodigo}) no volvió a tiempo`,
        cuerpo: `${v.quien ? `La tiene ${v.quien}. ` : ''}Pasó la devolución prevista: registrá la devolución o actualizá el plazo.`,
        enlace: `/propiedades/${v.propiedadId}#llaves`,
      });
      n++;
    });
  }
  return n;
}
