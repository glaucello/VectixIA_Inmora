import { ListaTasaciones } from '@/components/tasaciones/ListaTasaciones';
import { listado } from '@/server/servicios/tasaciones';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Tasaciones' };

const FILTROS = ['abiertas', 'informadas', 'canceladas', 'todas'] as const;
type Filtro = (typeof FILTROS)[number];

// Tasaciones: las que están en curso (por agendar, agendadas o con valores), las informadas y las canceladas.
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const u = await requerirSesionPagina('tasaciones.gestionar');
  const sp = await searchParams;
  const estado: Filtro = FILTROS.includes(sp.estado as Filtro) ? (sp.estado as Filtro) : 'abiertas';
  return <ListaTasaciones filas={await listado(u, estado)} estado={estado} />;
}
