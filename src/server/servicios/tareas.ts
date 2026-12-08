import 'server-only';
import { tienePermiso } from '@/dominio/permisos';
import type { Prioridad, Tarea } from '@/dominio/crm';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/crm';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import { conAcceso } from './oportunidades';
import { verPersona } from './personas';
import type { Usuario } from './sesion';

// Tareas del equipo: pendientes con vencimiento, vinculadas a una persona u oportunidad. Las del
// SLA las crea el worker; las demás, cada uno. Asignarle una tarea a otro pide poder reasignar.

const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa tarea.');

export async function misPendientes(u: Usuario): Promise<Tarea[]> {
  return repo.tareasPendientesDe(pool(), u.id);
}

export async function crear(
  u: Usuario,
  d: { titulo: string; detalle: string | null; responsableId: number | null; venceEn: string | null; prioridad: Prioridad; personaId: number | null; oportunidadId: number | null },
  ip: string | null,
): Promise<{ id: number }> {
  exigir(u, 'oportunidades.ver');
  return enTransaccion(async (cx) => {
    let personaId = d.personaId;
    if (d.oportunidadId) {
      const o = await conAcceso(cx, u, d.oportunidadId, 'oportunidades.editar');
      if (personaId && personaId !== o.personaId) throw new ErrorApp(400, 'oportunidad_ajena', 'Esa oportunidad es de otra persona.');
      personaId = o.personaId;
    } else if (personaId) {
      await verPersona(cx, u, personaId);
    }
    const responsableId = d.responsableId ?? u.id;
    if (responsableId !== u.id) {
      if (!tienePermiso(u, 'oportunidades.asignar')) throw new ErrorApp(403, 'responsable_ajeno', 'Solo podés crear tareas para vos.');
      if (!(await repo.agentes(cx)).some((a) => a.id === responsableId)) throw new ErrorApp(400, 'responsable_invalido', 'El responsable tiene que ser alguien activo del equipo.');
    }
    const id = await repo.crearTarea(cx, {
      titulo: d.titulo,
      detalle: d.detalle,
      responsableId,
      venceEn: d.venceEn ? new Date(d.venceEn) : null,
      prioridad: d.prioridad,
      personaId,
      oportunidadId: d.oportunidadId,
      propiedadId: null,
      origen: 'manual',
      creadoPor: u.id,
    });
    if (responsableId !== u.id) {
      await repo.notificar(cx, [responsableId], { tipo: 'crm.tarea', titulo: `Tarea nueva: ${d.titulo}`, cuerpo: `Te la asignó ${u.nombre}.`, enlace: personaId ? `/personas/${personaId}#tareas` : '/panel' });
    }
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'tareas.creada', entidad: 'tareas', entidadId: id, despues: { titulo: d.titulo, responsableId }, ip });
    return { id };
  });
}

/** Marca hecha, cancelada o la vuelve a pendiente: su responsable, quien la creó o quien puede reasignar. */
export async function cambiarEstado(u: Usuario, id: number, estado: Tarea['estado'], ip: string | null): Promise<void> {
  exigir(u, 'oportunidades.ver');
  await enTransaccion(async (cx) => {
    const t = await repo.tarea(cx, id, true);
    if (!t) throw noExiste();
    const propia = t.responsable.id === u.id || t.creadoPor === u.id;
    if (!propia && !tienePermiso(u, 'oportunidades.asignar')) throw noExiste();
    if (t.estado === estado) return;
    await repo.cambiarEstadoTarea(cx, id, estado);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: `tareas.${estado}`, entidad: 'tareas', entidadId: id, antes: { estado: t.estado }, despues: { estado }, ip });
  });
}

