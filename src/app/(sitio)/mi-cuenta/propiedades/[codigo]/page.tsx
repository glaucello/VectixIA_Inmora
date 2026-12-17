import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DocumentosPropiedad } from '@/components/propiedades/DocumentosPropiedad';
import { RendimientoPropiedad } from '@/components/propiedades/RendimientoPropiedad';
import { direccionDueno, precioDueno } from '@/components/portal/MisPropiedades';
import { cuandoLargo, NOMBRE_ESTADO_VISITA } from '@/dominio/agenda';
import { ESTADOS_PORTAL } from '@/dominio/portal-busqueda';
import { ESTADO_PARA_DUENO } from '@/dominio/propietarios';
import { cuentaPortalActual } from '@/server/portal-http';
import { ErrorApp } from '@/server/servicios/errores';
import { detalle, type DetalleDueno } from '@/server/servicios/propietarios';

export const metadata: Metadata = { title: 'Mi propiedad', robots: { index: false } };

type Props = { params: Promise<{ codigo: string }> };

/** Tablero del propietario: estado, estadísticas del sitio, visitas con la devolución del agente y documentos. */
export default async function MiPropiedad({ params }: Props) {
  const { codigo: crudo } = await params;
  const codigo = decodeURIComponent(crudo).toUpperCase().slice(0, 20);
  const cuenta = await cuentaPortalActual();
  if (!cuenta) redirect(`/portal/ingresar?siguiente=${encodeURIComponent(`/mi-cuenta/propiedades/${codigo}`)}`);
  let d: DetalleDueno;
  try {
    d = await detalle(cuenta, codigo);
  } catch (e) {
    if (e instanceof ErrorApp && e.estado === 404) notFound();
    throw e;
  }
  const p = d.propiedad;
  const estado = ESTADO_PARA_DUENO[p.estado];
  const enSitio = (ESTADOS_PORTAL as readonly string[]).includes(p.estado);
  const realizadas = d.visitas.filter((v) => v.estado === 'realizada');
  const proximas = d.visitas.filter((v) => (v.estado === 'solicitada' || v.estado === 'confirmada') && new Date(v.inicio) > new Date()).reverse();

  return (
    <div className="mi-cuenta mi-propiedad">
      <p className="crumb">
        <Link href="/mi-cuenta#propiedades">Mi cuenta</Link> › {p.codigo}
      </p>
      <h1>{direccionDueno(p) || `${p.tipo} en ${p.ubicacion}`}</h1>
      <p className="note">
        {p.tipo} en {p.ubicacion} · Código {p.codigo}
      </p>

      <section className="card mp-resumen" aria-labelledby="h-estado">
        <h2 id="h-estado" className="sr-only">
          Estado
        </h2>
        <div className="mp-cab">
          <span className={`mp-estado e-${p.estado}`}>{estado.nombre}</span>
          {enSitio && (
            <a href={`/propiedad/${p.codigo.toLowerCase()}`} target="_blank" rel="noopener">
              Ver cómo se ve en el sitio
            </a>
          )}
        </div>
        <p>{estado.texto}</p>
        <dl className="datos">
          <div>
            <dt>Precio</dt>
            <dd>{precioDueno(p)}</dd>
          </div>
          {p.responsable && (
            <div>
              <dt>Tu agente</dt>
              <dd>
                {p.responsable.nombre}
                <br />
                <a href={`mailto:${p.responsable.email}`}>{p.responsable.email}</a>
                {p.responsable.telefono && (
                  <>
                    {' · '}
                    <a href={`tel:${p.responsable.telefono.replace(/[^\d+]/g, '')}`}>{p.responsable.telefono}</a>
                  </>
                )}
              </dd>
            </div>
          )}
        </dl>
      </section>

      {d.rendimiento ? (
        <RendimientoPropiedad dias={d.rendimiento.dias} actual={d.rendimiento.actual} anterior={d.rendimiento.anterior} tasa={d.rendimiento.tasa} publicada={enSitio} />
      ) : (
        <section className="card" aria-labelledby="h-rendimiento">
          <h2 id="h-rendimiento">En el sitio</h2>
          <p className="note">Cuando esté publicada vas a ver acá, día por día, cuántas personas la miran, la guardan y consultan.</p>
        </section>
      )}

      <section className="card" aria-labelledby="h-visitas">
        <h2 id="h-visitas">Visitas</h2>
        {d.visitas.length === 0 ? (
          <p className="note">Todavía no hubo visitas en los últimos 6 meses.</p>
        ) : (
          <>
            <p>
              {realizadas.length === 1 ? '1 visita realizada' : `${realizadas.length} visitas realizadas`} en los últimos 6 meses
              {proximas.length > 0 && `, ${proximas.length === 1 ? '1 programada' : `${proximas.length} programadas`}`}.
            </p>
            <ul className="mp-visitas">
              {d.visitas
                .filter((v) => v.estado !== 'cancelada')
                .map((v, i) => (
                  <li key={i}>
                    <div className="mp-cab">
                      <b>{cuandoLargo(new Date(v.inicio))}</b>
                      <span className="note">{NOMBRE_ESTADO_VISITA[v.estado]}</span>
                    </div>
                    {v.devolucion && <p className="mp-devolucion">{v.devolucion}</p>}
                  </li>
                ))}
            </ul>
            <p className="note">Por privacidad no mostramos quién visitó. Lo que ves en cada visita es lo que te cuenta tu agente.</p>
          </>
        )}
      </section>

      <DocumentosPropiedad url={`/api/v1/portal/mis-propiedades/${p.codigo}/documentos`} documentos={d.documentos} puedeSubir enPortal />
    </div>
  );
}
