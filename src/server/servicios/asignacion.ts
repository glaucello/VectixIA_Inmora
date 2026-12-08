import 'server-only';
import type { ConfiguracionCrm, ReglaAsignacion } from '@/dominio/crm';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/crm';
import * as maestros from '../repos/maestros';
import * as parametros from '../repos/parametros';
import { filas } from '../repos/tipos';
import * as usuarios from '../repos/usuarios';
import { exigir } from './acceso';
import { PARAM } from './crm';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Configuración del CRM: reglas de asignación (la primera que coincide gana), si una consulta por
// una propiedad va a su captador, y el SLA de primera respuesta.


export async function configuracion(u: Usuario): Promise<ConfiguracionCrm> {
  exigir(u, 'crm.reglas');
  const db = pool();
  const [reglas, embudos, tipos, sucursales, equipo, slaMinutos, slaReasignar, alCaptador] = await Promise.all([
    repo.reglas(db),
    repo.embudos(db),
    maestros.tipos(db),
    usuarios.sucursales(db),
    repo.agentes(db),
    parametros.leer(db, PARAM.slaMinutos, 60),
    parametros.leer(db, PARAM.slaReasignar, false),
    parametros.leer(db, PARAM.alCaptador, true),
  ]);
  const ids = reglas.map((r) => r.ubicacionId).filter((x): x is number => x !== null);
  const rutas = ids.length ? await filas<{ id: number; ruta: string }>(db, `SELECT id, ruta FROM ubicaciones WHERE id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  return {
    reglas: reglas.map((r) => ({ ...r, ubicacion: rutas.find((x) => Number(x.id) === r.ubicacionId)?.ruta ?? null })),
    slaMinutos,
    slaReasignar,
    alCaptador,
    opciones: {
      embudos: embudos.map(({ id, clave, nombre }) => ({ id, clave, nombre })),
      tipos: tipos.map((t) => ({ id: t.id, nombre: t.nombre })),
      sucursales,
      equipo: equipo.map(({ id, nombre }) => ({ id, nombre })),
    },
  };
}

/** Reemplaza la lista completa (el orden de la lista es el orden de las reglas) y los parámetros. */
export async function guardar(
  u: Usuario,
  d: { reglas: Omit<ReglaAsignacion, 'id' | 'orden'>[]; slaMinutos: number; slaReasignar: boolean; alCaptador: boolean },
  ip: string | null,
): Promise<void> {
  exigir(u, 'crm.reglas');
  await enTransaccion(async (cx) => {
    const equipo = new Set((await repo.agentes(cx)).map((a) => a.id));
    const embudos = new Set((await repo.embudos(cx)).map((e) => e.id));
    const tipos = new Set((await maestros.tipos(cx)).map((t) => t.id));
    const sucursales = new Set((await usuarios.sucursales(cx)).map((s) => s.id));
    const enUso = new Set((await repo.reglas(cx)).map((r) => r.responsableId));
    for (const [i, r] of d.reglas.entries()) {
      const fila = `Regla ${i + 1}: `;
      // Una regla que ya existía con alguien que se dio de baja se puede conservar (queda inactiva en la práctica).
      if (!equipo.has(r.responsableId) && !enUso.has(r.responsableId)) throw new ErrorApp(400, 'responsable_invalido', `${fila}el responsable tiene que ser alguien activo del equipo.`);
      if (r.embudoId !== null && !embudos.has(r.embudoId)) throw new ErrorApp(400, 'embudo_invalido', `${fila}el embudo no existe.`);
      if (r.tipoPropiedadId !== null && !tipos.has(r.tipoPropiedadId)) throw new ErrorApp(400, 'tipo_invalido', `${fila}el tipo de propiedad no existe.`);
      if (r.sucursalId !== null && !sucursales.has(r.sucursalId)) throw new ErrorApp(400, 'sucursal_invalida', `${fila}la sucursal no existe.`);
      if (r.ubicacionId !== null && !(await repo.ubicacionesValidas(cx, [r.ubicacionId]))) throw new ErrorApp(400, 'ubicacion_invalida', `${fila}la ubicación no existe.`);
    }
    await repo.reemplazarReglas(cx, d.reglas);
    await parametros.guardar(cx, PARAM.slaMinutos, d.slaMinutos, u.id);
    await parametros.guardar(cx, PARAM.slaReasignar, d.slaReasignar, u.id);
    await parametros.guardar(cx, PARAM.alCaptador, d.alCaptador, u.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'crm.configuracion', detalle: { reglas: d.reglas.length, slaMinutos: d.slaMinutos, slaReasignar: d.slaReasignar, alCaptador: d.alCaptador }, ip });
  });
}

export type { ConfiguracionCrm };
