import Link from 'next/link';
import { ESTADOS_PROPIEDAD, NOMBRE_ESTADO, NOMBRE_OPERACION, OPERACIONES, POR_PAGINA, precioTexto, type FilaPropiedad, type FiltrosPropiedades } from '@/dominio/propiedades';
import { EstadoPropiedad } from './EstadoPropiedad';

interface Props {
  filas: FilaPropiedad[];
  total: number;
  filtros: FiltrosPropiedades;
  agentes: { id: number; nombre: string }[];
  puedeCrear: boolean;
  puedeImportar: boolean;
  puedeLlaves: boolean;
}

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

/** Listado de la cartera. Los filtros son un formulario GET: la dirección se puede guardar o compartir. */
export function Listado({ filas, total, filtros, agentes, puedeCrear, puedeImportar, puedeLlaves }: Props) {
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
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th scope="col">Propiedad</th>
                  <th scope="col">Operación y precio</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Captador</th>
                  <th scope="col">Actualizada</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <Link href={`/propiedades/${x.id}`} className="persona">
                        <b>{x.codigo}</b> · {x.titulo}
                      </Link>
                      <div className="note">{[x.direccion, x.ubicacion].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td>
                      {x.operaciones.map((o) => (
                        <div key={o.operacion}>
                          <span className="note">{NOMBRE_OPERACION[o.operacion]}:</span> <b style={{ whiteSpace: 'nowrap' }}>{precioTexto(o)}</b>
                        </div>
                      ))}
                    </td>
                    <td>
                      <EstadoPropiedad estado={x.estado} />
                    </td>
                    <td>{x.captador ?? <span className="note">Sin captador</span>}</td>
                    <td className="note">{fecha(x.actualizadoEn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
