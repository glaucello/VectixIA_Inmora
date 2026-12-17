import 'server-only';
import { sumaPorcentajes, type Titular } from '@/dominio/titulares';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/titulares';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import { verPersona } from './personas';
import { tienePermiso } from './permisos';
import { exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// Titulares de una propiedad (PLAN.md M3): personas del CRM, con porcentaje opcional (la suma no pasa
// de 100) y un interlocutor principal (siempre hay uno si hay titulares). Ver la lista alcanza con
// ver la propiedad; cambiarla pide editarla y, para sumar a alguien, poder ver a esa persona.

export async function deLaPropiedad(u: Usuario, propiedadId: number): Promise<{ titulares: Titular[]; puedeEditar: boolean }> {
  exigir(u, 'propiedades.ver');
  const db = pool();
  await exigirAcceso(db, u, propiedadId);
  const puedeEditar = tienePermiso(u, 'propiedades.editar') && (await exigirAcceso(db, u, propiedadId, 'propiedades.editar').then(() => true, () => false));
  return { titulares: await repo.deLaPropiedad(db, propiedadId), puedeEditar };
}

function revisarSuma(t: Pick<Titular, 'porcentaje'>[]) {
  const s = sumaPorcentajes(t);
  if (s > 100) throw new ErrorApp(400, 'porcentaje_excedido', `Los porcentajes suman ${s.toLocaleString('es-AR')} %: no pueden pasar de 100 %.`);
}

const auditar = (cx: Parameters<typeof auditoria.registrar>[0], u: Usuario, propiedadId: number, accion: string, despues: object, ip: string | null) =>
  auditoria.registrar(cx, { usuarioId: u.id, accion: `propiedades.titular_${accion}`, entidad: 'propiedades', entidadId: propiedadId, despues, ip });

export async function agregar(u: Usuario, propiedadId: number, d: { personaId: number; porcentaje: number | null; principal: boolean }, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await exigirAcceso(cx, u, propiedadId, 'propiedades.editar');
    await verPersona(cx, u, d.personaId);
    const t = await repo.deLaPropiedad(cx, propiedadId, true);
    if (t.some((x) => x.personaId === d.personaId)) throw new ErrorApp(409, 'titular_repetido', 'Esa persona ya es titular de esta propiedad.');
    revisarSuma([...t, { porcentaje: d.porcentaje }]);
    await repo.agregar(cx, propiedadId, { ...d, principal: false });
    await repo.fijarPrincipal(cx, propiedadId, d.principal || t.length === 0 ? d.personaId : null);
    await auditar(cx, u, propiedadId, 'agregado', d, ip);
  });
}

export async function editar(u: Usuario, propiedadId: number, personaId: number, d: { porcentaje: number | null; principal: boolean }, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await exigirAcceso(cx, u, propiedadId, 'propiedades.editar');
    const t = await repo.deLaPropiedad(cx, propiedadId, true);
    const antes = t.find((x) => x.personaId === personaId);
    if (!antes) throw new ErrorApp(404, 'no_encontrado', 'Esa persona no es titular de esta propiedad.');
    revisarSuma(t.map((x) => (x.personaId === personaId ? { ...x, porcentaje: d.porcentaje } : x)));
    // El principal no se "desmarca": se elige otro. Así siempre hay un interlocutor.
    await repo.editar(cx, propiedadId, personaId, { porcentaje: d.porcentaje, principal: antes.principal });
    if (d.principal && !antes.principal) await repo.fijarPrincipal(cx, propiedadId, personaId);
    await auditar(cx, u, propiedadId, 'editado', { personaId, ...d }, ip);
  });
}

export async function quitar(u: Usuario, propiedadId: number, personaId: number, ip: string | null): Promise<void> {
  exigir(u, 'propiedades.editar');
  await enTransaccion(async (cx) => {
    await exigirAcceso(cx, u, propiedadId, 'propiedades.editar');
    const t = await repo.deLaPropiedad(cx, propiedadId, true);
    if (!t.some((x) => x.personaId === personaId)) throw new ErrorApp(404, 'no_encontrado', 'Esa persona no es titular de esta propiedad.');
    await repo.quitar(cx, propiedadId, personaId);
    await repo.fijarPrincipal(cx, propiedadId, null);
    await auditar(cx, u, propiedadId, 'quitado', { personaId }, ip);
  });
}
