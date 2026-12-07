import { Listado } from '@/components/propiedades/Listado';
import { FiltrosPropiedades } from '@/server/esquemas/propiedades';
import { tienePermiso } from '@/server/servicios/permisos';
import { agentes, listar } from '@/server/servicios/propiedades';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Propiedades' };

// Inventario → Propiedades: la cartera según el alcance de cada uno, con búsqueda y filtros.
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const u = await requerirSesionPagina('propiedades.ver');
  const crudos = Object.fromEntries(Object.entries(await searchParams).filter(([, v]) => typeof v === 'string' && v !== ''));
  // Filtros inválidos en la dirección (editados a mano) se ignoran en vez de dar error.
  const r = FiltrosPropiedades.safeParse(crudos);
  const filtros = r.success ? r.data : {};
  const [lista, equipo] = await Promise.all([listar(u, filtros), agentes(u)]);
  return <Listado filas={lista.filas} total={lista.total} filtros={filtros} agentes={equipo} puedeCrear={tienePermiso(u, 'propiedades.crear')} puedeImportar={tienePermiso(u, 'propiedades.importar')} puedeLlaves={tienePermiso(u, 'llaves.gestionar')} />;
}
