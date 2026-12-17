import Link from 'next/link';
import { tasaConsulta } from '@/dominio/estadisticas';
import { tituloPorDefecto } from '@/dominio/propiedades';

interface Fila {
  id: number;
  codigo: string;
  titulo: string | null;
  ambientes: number | null;
  tipo: string;
  ubicacion: string;
  vistas: number;
  consultas: number;
}

/** Las propiedades más vistas en el sitio los últimos 30 días, con sus consultas. */
export function MasVistas({ filas }: { filas: Fila[] }) {
  return (
    <section className="card mas-vistas" aria-labelledby="t-mas-vistas">
      <h2 id="t-mas-vistas">Las más vistas en el sitio</h2>
      <p className="note">Últimos 30 días, sin robots ni visitas del equipo. Muchas vistas y pocas consultas puede ser precio, fotos o descripción.</p>
      {filas.length === 0 ? (
        <p className="note">Todavía no hay vistas registradas en el sitio.</p>
      ) : (
        <div className="mas-vistas-tabla">
          <table>
            <thead>
              <tr>
                <th scope="col">Propiedad</th>
                <th scope="col" className="num">Vistas</th>
                <th scope="col" className="num">Consultas</th>
                <th scope="col" className="num">Cada 100 vistas</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const t = tasaConsulta(f.consultas, f.vistas);
                return (
                  <tr key={f.id}>
                    <td>
                      <Link href={`/propiedades/${f.id}`}>{f.titulo ?? tituloPorDefecto(f)}</Link>
                      <div className="note">{f.codigo} · {f.ubicacion}</div>
                    </td>
                    <td className="num">{f.vistas.toLocaleString('es-AR')}</td>
                    <td className="num">{f.consultas.toLocaleString('es-AR')}</td>
                    <td className="num">{t === null ? '—' : t.toLocaleString('es-AR')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
