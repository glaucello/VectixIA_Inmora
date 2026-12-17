import Link from 'next/link';
import { EstadoChip } from '@/components/EstadoChip';
import { NOMBRE_TERMOMETRO, type EstadoTermometro } from '@/dominio/termometro';

interface Fila {
  id: number;
  codigo: string;
  titulo: string;
  estado: EstadoTermometro;
  desde: string;
  vistas: number;
  consultas: number;
  responsable: string | null;
}

const desdeTexto = (f: string, hoy: string) => {
  const d = Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${f}T12:00:00Z`)) / 86_400_000);
  return d <= 0 ? 'desde hoy' : d === 1 ? 'desde ayer' : `hace ${d} días`;
};

/** Panel: publicadas que piden atención según el termómetro (las que le tocan a quien mira). */
export function ParaRevisar({ filas, total, dias, hoy, verResponsable }: { filas: Fila[]; total: number; dias: number; hoy: string; verResponsable: boolean }) {
  return (
    <section className="card mas-vistas para-revisar" aria-labelledby="t-para-revisar">
      <h2 id="t-para-revisar">Propiedades para revisar{total > 0 ? ` (${total})` : ''}</h2>
      <p className="note">Publicadas que la miran y no consultan, o sin consultas ni visitas en {dias} días. En cada ficha, el termómetro dice qué hacer.</p>
      {filas.length === 0 ? (
        <p className="note">Ninguna por ahora: todas las publicadas tienen movimiento o son recientes.</p>
      ) : (
        <div className="mas-vistas-tabla">
          <table>
            <thead>
              <tr>
                <th scope="col">Propiedad</th>
                <th scope="col">Termómetro</th>
                <th scope="col" className="num">Vistas</th>
                <th scope="col" className="num">Consultas</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td>
                    <Link href={`/propiedades/${f.id}#termometro`}>{f.titulo}</Link>
                    <div className="note">
                      {f.codigo}
                      {verResponsable && f.responsable && ` · ${f.responsable}`}
                    </div>
                  </td>
                  <td>
                    <EstadoChip tipo="atencion">{NOMBRE_TERMOMETRO[f.estado]}</EstadoChip>
                    <div className="note">{desdeTexto(f.desde, hoy)}</div>
                  </td>
                  <td className="num">{f.vistas.toLocaleString('es-AR')}</td>
                  <td className="num">{f.consultas.toLocaleString('es-AR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {total > filas.length && <p className="note">Y {total - filas.length} más.</p>}
        </div>
      )}
    </section>
  );
}
