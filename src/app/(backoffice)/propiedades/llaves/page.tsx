import Link from 'next/link';
import { EstadoChip } from '@/components/EstadoChip';
import { CHIP_LLAVE, fechaHora } from '@/components/propiedades/llaves-comun';
import { NOMBRE_ESTADO_LLAVE } from '@/dominio/medios';
import { fueraDeOficina } from '@/server/servicios/llaves';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Llaves' };

// Inventario → Llaves: las que no están en la oficina (retiradas, extraviadas o devueltas al
// propietario), primero las que no volvieron a tiempo. Los movimientos se registran en cada ficha.
export default async function Pagina() {
  const u = await requerirSesionPagina('llaves.gestionar');
  const lista = await fueraDeOficina(u);
  const vencidas = lista.filter((l) => l.vencida).length;
  return (
    <>
      <div className="bar">
        <div>
          <p className="crumb">
            <Link href="/propiedades">Propiedades</Link> › Llaves
          </p>
          <h1 className="pt">Llaves fuera de la oficina</h1>
          <p className="note">
            {lista.length === 0
              ? 'Todas las llaves registradas están en la oficina.'
              : `${lista.length} ${lista.length === 1 ? 'llave' : 'llaves'} afuera${vencidas ? `, ${vencidas} ${vencidas === 1 ? 'vencida' : 'vencidas'}` : ''}. Los retiros y devoluciones se registran en la ficha de cada propiedad.`}
          </p>
        </div>
      </div>
      {lista.length > 0 && (
        <div className="card tw">
          <table>
            <thead>
              <tr>
                <th scope="col">Llavero</th>
                <th scope="col">Propiedad</th>
                <th scope="col">Estado</th>
                <th scope="col">La tiene</th>
                <th scope="col">Desde</th>
                <th scope="col">Vuelve</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((l) => (
                <tr key={l.id}>
                  <td>
                    <b>{l.codigo}</b>
                    {l.descripcion && <div className="note">{l.descripcion}</div>}
                  </td>
                  <td>
                    <Link href={`/propiedades/${l.propiedadId}#llaves`} className="persona">
                      <b>{l.propiedadCodigo}</b> · {l.propiedad}
                    </Link>
                  </td>
                  <td>
                    <EstadoChip tipo={l.vencida ? 'atencion' : CHIP_LLAVE[l.estado]}>{l.vencida ? 'Vencida' : NOMBRE_ESTADO_LLAVE[l.estado]}</EstadoChip>
                  </td>
                  <td>{l.estado === 'retirada' ? (l.quien ?? <span className="note">Sin registrar</span>) : <span className="note">—</span>}</td>
                  <td className="note">{l.desde ? fechaHora(l.desde) : '—'}</td>
                  <td className={l.vencida ? undefined : 'note'}>{l.devolucionPrevista ? fechaHora(l.devolucionPrevista) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
