import Link from 'next/link';
import { ESTADOS_PROPIEDAD, NOMBRE_ESTADO, NOMBRE_OPERACION, OPERACIONES, POR_PAGINA, type FilaPropiedad, type FiltrosPropiedades } from '@/dominio/propiedades';
import { TablaPropiedades } from './TablaPropiedades';

interface Props {
  filas: FilaPropiedad[];
  total: number;
  filtros: FiltrosPropiedades;
  agentes: { id: number; nombre: string }[];
  puedeCrear: boolean;
  puedeImportar: boolean;
  puedeLlaves: boolean;
  /** Con permiso de edición: datos para las acciones masivas. */
  masivo: Parameters<typeof TablaPropiedades>[0]['masivo'];
}

/** Listado de la cartera. Los filtros son un formulario GET: la dirección se puede guardar o compartir. */
export function Listado({ filas, total, filtros, agentes, puedeCrear, puedeImportar, puedeLlaves, masivo }: Props) {
  const pagina = filtros.pagina ?? 1;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const conPagina = (n: number) => {
    const q = new URLSearchParams(Object.entries({ ...filtros, pagina: n }).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]));
    return `/propiedades?${q}`;
  };
  const hayFiltros = Boolean(filtros.q || filtros.estado || filtros.operacion || filtros.agente);

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Propiedades</h1>
          <p className="note">
            {total.toLocaleString('es-AR')} {total === 1 ? 'propiedad' : 'propiedades'}
            {hayFiltros ? ' con estos filtros' : ''}. Las dadas de baja se ven filtrando por estado.
          </p>
        </div>
        <div className="acciones">
          {puedeLlaves && (
            <Link href="/propiedades/llaves" className="btn">
              Llaves
            </Link>
          )}
          {puedeImportar && (
            <Link href="/propiedades/importar" className="btn">
              Importar Excel o CSV
            </Link>
          )}
          {puedeCrear && (
            <Link href="/propiedades/nueva" className="btn p">
              + Nueva propiedad
            </Link>
          )}
        </div>
      </div>

      <form method="get" action="/propiedades" className="card row" role="search" aria-label="Filtrar propiedades" style={{ alignItems: 'flex-end' }}>
        <label className="srch" style={{ flex: '1 1 280px' }}>
          <span className="sr-only">Buscar</span>
          <input type="search" name="q" defaultValue={filtros.q ?? ''} placeholder="Código, calle, título o barrio" />
        </label>
        <label className="sl">
          Estado
          <select name="estado" defaultValue={filtros.estado ?? ''}>
            <option value="">Todos (sin bajas)</option>
            {ESTADOS_PROPIEDAD.map((e) => (
              <option key={e} value={e}>
                {NOMBRE_ESTADO[e]}
              </option>
            ))}
          </select>
        </label>
        <label className="sl">
          Operación
          <select name="operacion" defaultValue={filtros.operacion ?? ''}>
            <option value="">Todas</option>
            {OPERACIONES.map((o) => (
              <option key={o} value={o}>
                {NOMBRE_OPERACION[o]}
              </option>
            ))}
          </select>
        </label>
        {agentes.length > 1 && (
          <label className="sl">
            Agente
            <select name="agente" defaultValue={filtros.agente ? String(filtros.agente) : ''}>
              <option value="">Todos</option>
              {agentes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" className="btn dk">
          Filtrar
        </button>
        {hayFiltros && (
          <Link href="/propiedades" className="btn">
            Limpiar
          </Link>
        )}
      </form>

      <section className="card" aria-label="Listado de propiedades">
        {filas.length === 0 ? (
          <div className="vacio">
            <p>{hayFiltros ? 'No hay propiedades con estos filtros.' : 'Todavía no hay propiedades cargadas.'}</p>
            {puedeCrear && !hayFiltros && (
              <Link href="/propiedades/nueva" className="btn p">
                Cargar la primera
              </Link>
            )}
          </div>
        ) : (
          <TablaPropiedades filas={filas} masivo={masivo} />
        )}
        {paginas > 1 && (
          <nav className="paginas" aria-label="Páginas">
            {pagina > 1 && (
              <Link href={conPagina(pagina - 1)} className="btn sm">
                Anterior
              </Link>
            )}
            <span className="note">
              Página {pagina} de {paginas}
            </span>
            {pagina < paginas && (
              <Link href={conPagina(pagina + 1)} className="btn sm">
                Siguiente
              </Link>
            )}
          </nav>
        )}
      </section>
    </>
  );
}
