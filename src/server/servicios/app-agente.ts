import 'server-only';
import { esFecha, fechaAr, instanteAr, sumarDias, type Visita } from '@/dominio/agenda';
import type { FichaCalle, LlaveDia, MiDia, PropiedadDia } from '@/dominio/app-agente';
import { MAX_MEDIOS, type EstadoLlave } from '@/dominio/medios';
import { tienePermiso, type Permiso } from '@/dominio/permisos';
import { ESTADOS_PORTAL } from '@/dominio/portal-busqueda';
import { tituloPorDefecto } from '@/dominio/propiedades';
import { pool } from '../db';
import * as agendaRepo from '../repos/agenda';
import * as repo from '../repos/app-agente';
import * as maestros from './maestros';
import * as mediosRepo from '../repos/medios';
import * as propiedadesRepo from '../repos/propiedades';
import * as tasacionesRepo from '../repos/tasaciones';
import type { Ejecutor } from '../repos/tipos';
import { exigir } from './acceso';
import { ErrorApp } from './errores';
import { exigirAcceso } from './propiedades';
import type { Usuario } from './sesion';

// App del agente: lo suyo del día, esté donde esté. Las acciones (confirmar, devolución, llaves y
// fotos) usan los mismos endpoints del panel, que vuelven a controlar permiso y alcance.

async function puedeEn(ex: Ejecutor, u: Usuario, propiedadId: number, permiso?: Permiso): Promise<boolean> {
  if (!tienePermiso(u, permiso ?? 'propiedades.ver')) return false;
  try {
    await exigirAcceso(ex, u, propiedadId, permiso);
    return true;
  } catch (e) {
    if (e instanceof ErrorApp) return false;
    throw e;
  }
}

function aLlave(u: Usuario, l: repo.LlaveFila, gestiona: boolean): LlaveDia {
  const es = (e: EstadoLlave) => l.estado === e;
  return {
    id: l.id,
    codigo: l.codigo,
    estado: l.estado,
    quien: l.quien,
    laTengo: l.quienId === u.id,
    vencida: l.vencida,
    puede: { retirar: gestiona && es('en_oficina'), devolver: gestiona && es('retirada') },
  };
}

/** Dirección, llaves y lugar para fotos de cada propiedad, por código. */
async function lugaresDe(ex: Ejecutor, u: Usuario, codigos: string[]): Promise<Map<string, PropiedadDia>> {
  const ls = await repo.lugares(ex, [...new Set(codigos)]);
  const llaves = await repo.llavesDe(ex, ls.map((l) => l.id));
  const r = new Map<string, PropiedadDia>();
  for (const l of ls) {
    const [gestiona, edita] = await Promise.all([puedeEn(ex, u, l.id, 'llaves.gestionar'), puedeEn(ex, u, l.id, 'propiedades.editar')]);
    r.set(l.codigo, {
      id: l.id,
      destino: l.destino,
      llaves: llaves.filter((x) => x.propiedadId === l.id).map((x) => aLlave(u, x, gestiona)),
      lugarFotos: edita ? Math.max(0, MAX_MEDIOS - l.medios) : 0,
    });
  }
  return r;
}

const limpia = ({ base: _b, ...v }: Omit<Visita, 'puede'> & { base: unknown }): Visita => ({ ...v, puede: { gestionar: true } });

/** Las visitas y tasaciones a cargo de la persona en un día, con lo que hace falta en la calle. */
export async function miDia(u: Usuario, fecha?: string | null): Promise<MiDia> {
  exigir(u, 'visitas.gestionar');
  const db = pool();
  const dia = esFecha(fecha) ? fecha : fechaAr(new Date());
  const desde = instanteAr(dia, '00:00');
  const hasta = instanteAr(sumarDias(dia, 1), '00:00');
  const mias = { tipo: 'propios', usuarioId: u.id } as const;
  const [visitas, tasaciones, sin] = await Promise.all([
    agendaRepo.entre(db, desde, hasta, mias, u.id),
    tasacionesRepo.entre(db, desde, hasta, { tipo: 'usuarios', ids: [u.id] }, null),
    agendaRepo.sinDevolucion(db, mias, new Date()),
  ]);
  const activas = visitas.filter((v) => v.estado !== 'cancelada');
  const lugares = await lugaresDe(db, u, [...activas.map((v) => v.propiedad.codigo), ...tasaciones.map((t) => t.codigo)]);
  const lugar = (codigo: string, zona: string, id: number): PropiedadDia => lugares.get(codigo) ?? { id, destino: { direccion: null, zona, punto: null }, llaves: [], lugarFotos: 0 };
  return {
    fecha: dia,
    visitas: activas.map((v) => ({ ...limpia(v), lugar: lugar(v.propiedad.codigo, v.propiedad.zona, v.propiedad.id) })),
    tasaciones: tasaciones.map((t) => ({ ...t, lugar: lugar(t.codigo, t.zona, 0) })),
    pendientes: sin.filter((v) => v.agente.id === u.id && fechaAr(new Date(v.inicio)) !== dia).map(limpia),
    puede: { tasaciones: tienePermiso(u, 'tasaciones.gestionar') },
  };
}

/** Una visita propia con las llaves de la propiedad, para cargar la devolución al salir. */
export async function visitaPropia(u: Usuario, id: number): Promise<{ visita: Visita; llaves: LlaveDia[] }> {
  exigir(u, 'visitas.gestionar');
  const db = pool();
  const v = await agendaRepo.porId(db, id);
  if (!v || v.agente.id !== u.id) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa visita.');
  const lugares = await lugaresDe(db, u, [v.propiedad.codigo]);
  return { visita: limpia(v), llaves: lugares.get(v.propiedad.codigo)?.llaves ?? [] };
}

/**
 * Ficha de solo lectura para mostrar en la calle. La ve quien ve la propiedad en el panel y también
 * quien tiene una visita a cargo ahí, aunque la haya captado otra persona del equipo.
 */
export async function fichaCalle(u: Usuario, id: number): Promise<FichaCalle> {
  const db = pool();
  const noExiste = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad.');
  const completa = await puedeEn(db, u, id);
  if (!completa && !(tienePermiso(u, 'visitas.gestionar') && (await repo.visitaAhi(db, u.id, id)))) throw noExiste();
  const propiedad = await propiedadesRepo.porId(db, id);
  if (!propiedad) throw noExiste();
  const [lugares, medios, m] = await Promise.all([lugaresDe(db, u, [propiedad.codigo]), mediosRepo.deLaPropiedad(db, id), maestros.leer()]);
  // Sin acceso a la ficha del panel, las fotos salen por la dirección pública: solo si está publicada.
  const publicada = (ESTADOS_PORTAL as readonly string[]).includes(propiedad.estado) && propiedad.operaciones.some((o) => o.publicada);
  const titulo = propiedad.titulo ?? tituloPorDefecto(propiedad);
  return {
    propiedad,
    lugar: lugares.get(propiedad.codigo)!,
    amenities: m.amenities.filter((a) => propiedad.amenities.includes(a.id)).map((a) => a.nombre),
    fotos: completa || publicada ? medios.filter((x) => x.tipo === 'foto').map((x, i) => ({ id: x.id, alt: x.textoAlternativo ?? `${titulo} (foto ${i + 1})`, publica: !completa })) : [],
    completa,
  };
}
