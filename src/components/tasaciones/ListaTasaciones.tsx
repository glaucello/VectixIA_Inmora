import Link from 'next/link';
import { fechaHora } from '@/components/crm/comun';
import { NOMBRE_OPERACION_TASACION, plata, type TasacionResumen } from '@/dominio/tasaciones';
import { ChipTasacion } from './ChipTasacion';

const PESTANAS = [
  { clave: 'abiertas', texto: 'En curso' },
  { clave: 'informadas', texto: 'Informadas' },
  { clave: 'canceladas', texto: 'Canceladas' },
  { clave: 'todas', texto: 'Todas' },
] as const;

const VACIO: Record<string, string> = {
  abiertas: 'No hay tasaciones en curso. Se agendan desde la oportunidad de captación, en la ficha del propietario.',
  informadas: 'Todavía no se informó ninguna tasación.',
  canceladas: 'No hay tasaciones canceladas.',
  todas: 'Todavía no hay tasaciones. Se agendan desde la oportunidad de captación, en la ficha del propietario.',
};

/** Listado de tasaciones con su visita, el tasador y el valor sugerido. */
export function ListaTasaciones({ filas, estado }: { filas: TasacionResumen[]; estado: string }) {
  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Tasaciones</h1>
          <p className="note">Comparables, valores y el informe en PDF para el propietario.</p>
        </div>
        <nav className="seg" aria-label="Filtrar tasaciones">
          {PESTANAS.map((p) => (
            <Link key={p.clave} href={p.clave === 'abiertas' ? '/tasaciones' : `/tasaciones?estado=${p.clave}`} className={estado === p.clave ? 'on' : undefined} aria-current={estado === p.clave ? 'page' : undefined}>
              {p.texto}
            </Link>
          ))}
        </nav>
      </div>

      <section className="card" aria-label="Listado de tasaciones">
        {filas.length === 0 ? (
          <div className="vacio">
            <p>{VACIO[estado]}</p>
          </div>
        ) : (
          <div className="tw">
            <table className="tabla-tasaciones">
              <thead>
                <tr>
                  <th scope="col">Propiedad</th>
                  <th scope="col">Propietario</th>
                  <th scope="col">Visita</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="num">
                    Valor sugerido
                  </th>
                </tr>
              </thead>
              <tbody>
                {filas.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/tasaciones/${t.id}`} className="persona">
                        <b>{t.direccion || t.propiedad.codigo}</b>
                      </Link>
                      <div className="note">
                        {t.propiedad.codigo} · {t.zona} · {NOMBRE_OPERACION_TASACION[t.operacion]}
                      </div>
                    </td>
                    <td>{t.propietario ? <Link className="ln2" href={`/personas/${t.propietario.id}`}>{t.propietario.nombre}</Link> : <span className="note">Sin cargar</span>}</td>
                    <td>
                      {t.fechaVisita ? fechaHora(t.fechaVisita) : <span className="note">Sin fecha</span>}
                      {t.tasador && <div className="note">{t.tasador.nombre}</div>}
                    </td>
                    <td>
                      <ChipTasacion t={t} />
                    </td>
                    <td className="num">{t.valorSugerido !== null ? plata(t.valorSugerido, t.moneda) : <span className="note">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
