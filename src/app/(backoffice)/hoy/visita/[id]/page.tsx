import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChipVisita } from '@/components/agenda/ChipVisita';
import { DevolucionVisita } from '@/components/app-agente/DevolucionVisita';
import { admiteResultado, cuandoLargo, estaActiva } from '@/dominio/agenda';
import { visitaPropia } from '@/server/servicios/app-agente';
import { ErrorApp } from '@/server/servicios/errores';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Devolución de la visita' };

// Se abre desde "Mi día" al salir de la visita.
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirSesionPagina('visitas.gestionar');
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const { visita: v, llaves } = await visitaPropia(u, Number(id)).catch((e: unknown) => {
    if (e instanceof ErrorApp && e.estado === 404) notFound();
    throw e;
  });
  const ahora = new Date();
  return (
    <div className="calle">
      <p className="crumb">
        <Link href="/hoy">‹ Mi día</Link>
      </p>
      <div>
        <h1>Devolución de la visita</h1>
        <p className="note">
          {v.persona.nombre}, {v.propiedad.codigo}, {cuandoLargo(new Date(v.inicio))}
        </p>
      </div>
      <section className="card">
        {admiteResultado(v, ahora) ? (
          <DevolucionVisita visitaId={v.id} usuarioId={u.id} llaves={llaves.filter((l) => l.laTengo && l.puede.devolver)} />
        ) : (
          <div className="stk">
            <div>
              <ChipVisita v={v} ahora={ahora} />
            </div>
            <p style={{ margin: 0 }}>{estaActiva(v) ? 'La devolución se carga cuando la visita ya empezó.' : 'Esta visita ya tiene su resultado cargado o está cancelada.'}</p>
          </div>
        )}
      </section>
    </div>
  );
}
