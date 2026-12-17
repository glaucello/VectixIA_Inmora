import { aQuery, type FiltrosPortal } from '@/dominio/portal-busqueda';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' });

/**
 * "Lo que buscan en el sitio y no encuentran": búsquedas del portal sin resultados de los últimos
 * 30 días, agrupadas. Sirve para saber qué captar. Sin datos de quién buscó.
 */
export function DemandaSinOferta({ filas, total }: { filas: { descripcion: string; criterios: FiltrosPortal; veces: number; ultima: string }[]; total: number }) {
  return (
    <section className="card demanda-sin-oferta" aria-labelledby="t-sin-oferta">
      <h2 id="t-sin-oferta">Lo que buscan en el sitio y no encuentran</h2>
      <p className="note">Búsquedas del sitio sin ningún resultado en los últimos 30 días{total ? ` (${total} en total)` : ''}. Cada visitante cuenta una vez por día.</p>
      {filas.length === 0 ? (
        <p className="note">Por ahora, todo lo que buscaron tuvo al menos un resultado.</p>
      ) : (
        <ol className="lista-simple">
          {filas.map((f) => (
            <li key={f.descripcion + f.ultima}>
              <div>
                <a className="ln2" href={`/buscar${aQuery(f.criterios)}`} target="_blank" rel="noopener">
                  {f.descripcion}
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
                <div className="note">Última vez: {fecha(f.ultima)}</div>
              </div>
              <b className="veces">{f.veces === 1 ? '1 vez' : `${f.veces} veces`}</b>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
