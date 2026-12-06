import { EstadoChip } from '@/components/EstadoChip';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { temaDelSitio } from '@/server/servicios/tema';

export const metadata = { title: 'Panel' };

/** Panel del backoffice. Las tareas del día, la agenda y el embudo llegan con la Fase 2. */
export default async function Panel() {
  const u = await requerirSesionPagina();
  const tema = await temaDelSitio();
  const nombre = u.nombre.split(/\s+/)[0];
  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Hola, {nombre}</h1>
          <p className="note">Estás en el backoffice de {tema.nombreComercial}.</p>
        </div>
      </div>
      <section className="card vacio" aria-labelledby="panel-fase">
        <EstadoChip tipo="pendiente">Fase 1 · fundaciones</EstadoChip>
        <h2 id="panel-fase">Todavía no hay datos para mostrar</h2>
        <p>
          Lo que hay que resolver hoy, la agenda del día y el embudo de los últimos 30 días aparecen acá cuando se programen las
          propiedades y el CRM (Fase 2).
        </p>
      </section>
    </>
  );
}
