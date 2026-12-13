import 'server-only';
import type { DatosInmobiliaria, DatosMatriculado, Matriculado } from '@/dominio/inmobiliaria';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/inmobiliaria';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// Datos de la inmobiliaria: contacto, datos legales y corredores matriculados. Los usan el pie del
// portal, los botones de contacto de la ficha y los PDF. Los corredores no se borran: se desactivan.

export async function leer(u: Usuario): Promise<{ datos: DatosInmobiliaria; matriculados: Matriculado[] }> {
  exigir(u, 'configuracion.ver');
  const db = pool();
  const [datos, matriculados] = await Promise.all([repo.datos(db), repo.matriculados(db)]);
  return { datos, matriculados };
}

export async function guardar(u: Usuario, d: DatosInmobiliaria, ip: string | null): Promise<DatosInmobiliaria> {
  exigir(u, 'configuracion.editar');
  await enTransaccion(async (cx) => {
    const antes = await repo.datos(cx, true);
    await repo.guardar(cx, d, u.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'inmobiliaria.datos_editados', entidad: 'configuracion_inmobiliaria', entidadId: 1, antes, despues: d, ip });
  });
  return d;
}

const igual = (a: string | null, b: string | null) => (a ?? '').toLocaleLowerCase('es') === (b ?? '').toLocaleLowerCase('es');

/**
 * Alta (id null) o edición. Mientras haya corredores activos, uno y solo uno es el principal: el
 * primero queda marcado solo, y para cambiarlo se marca a otro (así los documentos no quedan sin firma).
 */
export async function guardarMatriculado(u: Usuario, id: number | null, d: DatosMatriculado, ip: string | null): Promise<number> {
  exigir(u, 'configuracion.editar');
  return enTransaccion(async (cx) => {
    await repo.datos(cx, true); // Un cambio por vez: evita dos principales a la vez.
    const lista = await repo.matriculados(cx);
    const antes = id === null ? null : lista.find((m) => m.id === id);
    if (antes === undefined) throw new ErrorApp(404, 'no_encontrado', 'No encontramos a ese corredor.');
    const otros = lista.filter((m) => m.id !== id);
    if (otros.some((m) => igual(m.matricula, d.matricula) && igual(m.colegio, d.colegio))) throw new ErrorApp(409, 'matricula_repetida', 'Esa matrícula ya está cargada.');

    const otroPrincipal = otros.some((m) => m.activo && m.principal);
    if (antes?.activo && antes.principal && otros.some((m) => m.activo) && !(d.activo && d.principal)) {
      throw new ErrorApp(409, 'falta_principal', 'Primero marcá a otro corredor como principal: es quien figura en el portal y los documentos.');
    }
    const nuevo: DatosMatriculado = { ...d, principal: d.activo && (d.principal || !otroPrincipal) };
    if (nuevo.principal) await repo.quitarPrincipal(cx, id ?? 0);
    const final = id ?? (await repo.crearMatriculado(cx, nuevo));
    if (id !== null) await repo.editarMatriculado(cx, id, nuevo);
    await auditoria.registrar(cx, {
      usuarioId: u.id, accion: id === null ? 'inmobiliaria.matriculado_creado' : 'inmobiliaria.matriculado_editado',
      entidad: 'matriculados', entidadId: final, antes: antes ?? undefined, despues: nuevo, ip,
    });
    return final;
  });
}
