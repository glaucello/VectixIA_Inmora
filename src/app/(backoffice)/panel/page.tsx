import Link from 'next/link';
import { ChipVisita } from '@/components/agenda/ChipVisita';
import { ChipSla } from '@/components/crm/comun';
import { DemandaSinOferta } from '@/components/crm/DemandaSinOferta';
import { MasVistas } from '@/components/crm/MasVistas';
import { ParaRevisar } from '@/components/propiedades/ParaRevisar';
import { TareasPanel } from '@/components/crm/TareasPanel';
import { fechaAr, fechaLegible, horaAr } from '@/dominio/agenda';
import { detalleTarjeta } from '@/dominio/crm';
import { demandaSinOferta } from '@/server/servicios/cuenta-buscador';
import { masVistas } from '@/server/servicios/estadisticas';
import { paraRevisar } from '@/server/servicios/termometro';
import { enArgentina } from '@/dominio/cotizaciones';
import { resumenPanel } from '@/server/servicios/oportunidades';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { misPendientes } from '@/server/servicios/tareas';
import { resumenHoy } from '@/server/servicios/visitas';
import { tienePermiso } from '@/dominio/permisos';
import { temaDelSitio } from '@/server/servicios/tema';

export const metadata = { title: 'Panel' };

const minutos = (m: number) => (m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round((m / 60) * 10) / 10} h` : `${Math.round(m / 1440)} días`);

/** Panel del backoffice: tareas, consultas sin responder y el embudo de los últimos 30 días. */
export default async function Panel() {
  const u = await requerirSesionPagina();
  const [tema, resumen, tareas, agenda, sinOferta, vistas, revisar] = await Promise.all([
    temaDelSitio(),
    resumenPanel(u),
    tienePermiso(u, 'oportunidades.ver') ? misPendientes(u) : Promise.resolve([]),
    resumenHoy(u),
    tienePermiso(u, 'reportes.ver') ? demandaSinOferta() : Promise.resolve(null),
    tienePermiso(u, 'reportes.ver') ? masVistas() : Promise.resolve(null),
    tienePermiso(u, 'propiedades.ver') ? paraRevisar(u) : Promise.resolve(null),
  ]);
  const nombre = u.nombre.split(/\s+/)[0];
  const ahora = new Date();
  const vencidas = resumen?.sinContactar.filter((t) => t.sla?.estado === 'vencido').length ?? 0;

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Hola, {nombre}</h1>
          <p className="note">Estás en el backoffice de {tema.nombreComercial}.</p>
        </div>
      </div>
      {!resumen ? (
        <section className="card">
          <p>Desde el menú llegás a las secciones que tenés habilitadas.</p>
        </section>
      ) : (
        <>
          <div className="kpis">
            <section className="card kpi">
              <h2>Tareas pendientes</h2>
              <p className="v">{tareas.length}</p>
              <p className="sub note">{tareas.filter((t) => t.venceEn && new Date(t.venceEn) < ahora).length} vencidas</p>
            </section>
            <section className="card kpi">
              <h2>Sin responder</h2>
              <p className="v">{resumen.sinContactar.length}</p>
              <p className="sub note">{vencidas > 0 ? `${vencidas} con el plazo vencido` : 'Ninguna fuera de plazo'}</p>
            </section>
            <section className="card kpi">
              <h2>Primera respuesta promedio</h2>
              <p className="v">{resumen.promedioPrimeraRespuesta === null ? '—' : minutos(resumen.promedioPrimeraRespuesta)}</p>
              <p className="sub note">Últimos 30 días{resumen.slaMinutos > 0 ? ` · objetivo ${minutos(resumen.slaMinutos)}` : ''}</p>
            </section>
            <section className="card kpi">
              <h2>Oportunidades nuevas</h2>
              <p className="v">{resumen.embudos.reduce((s, e) => s + (e.etapas[0]?.cantidad ?? 0), 0)}</p>
              <p className="sub note">Últimos 30 días, los dos embudos</p>
            </section>
          </div>

          {agenda && (
            <div className="g2">
              <section className="card" aria-labelledby="t-hoy">
                <div className="titulo-seccion">
                  <h2 id="t-hoy">Mis visitas de hoy</h2>
                  <Link className="ln2" href="/agenda">
                    Ver la agenda
                  </Link>
                </div>
                {agenda.hoy.length === 0 ? (
                  <p className="note">No tenés visitas hoy.</p>
                ) : (
                  <ul className="tareas">
                    {agenda.hoy.map((v) => (
                      <li key={v.id}>
                        <div>
                          <b>{horaAr(new Date(v.inicio))}</b>{' '}
                          <Link className="ln2" href={`/personas/${v.persona.id}#visitas`}>
                            {v.persona.nombre}
                          </Link>
                          <div className="note">
                            {v.propiedad.codigo} · {v.propiedad.direccion ?? v.propiedad.zona}
                          </div>
                        </div>
                        <ChipVisita v={v} ahora={ahora} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="card" aria-labelledby="t-devol">
                <h2 id="t-devol">Visitas sin devolución</h2>
                {agenda.sinDevolucion.length === 0 ? (
                  <p className="note">Cargaste la devolución de todas las visitas.</p>
                ) : (
                  <ul className="tareas">
                    {agenda.sinDevolucion.map((v) => (
                      <li key={v.id}>
                        <div>
                          <Link className="ln2" href={`/agenda?desde=${fechaAr(new Date(v.inicio))}`}>
                            {v.persona.nombre}
                          </Link>
                          <div className="note">
                            {v.propiedad.codigo} · {fechaLegible(fechaAr(new Date(v.inicio)))} {horaAr(new Date(v.inicio))}
                            {v.agente.id !== u.id && ` · ${v.agente.nombre}`}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          <div className="g2">
            <section className="card" aria-labelledby="t-sin">
              <h2 id="t-sin">Consultas sin responder</h2>
              {resumen.sinContactar.length === 0 ? (
                <p className="note">Todas las consultas tienen respuesta.</p>
              ) : (
                <ul className="tareas">
                  {resumen.sinContactar.map((t) => (
                    <li key={t.id}>
                      <div>
                        <Link className="ln2" href={`/personas/${t.persona.id}#op-${t.id}`}>
                          <b>{t.persona.nombre}</b>
                        </Link>
                        <div className="note">
                          {detalleTarjeta(t)}
                          {resumen.verTodos && ` · ${t.responsable?.nombre ?? 'sin responsable'}`}
                        </div>
                      </div>
                      {t.sla && <ChipSla sla={t.sla} ahora={ahora} />}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card" aria-labelledby="t-tareas">
              <h2 id="t-tareas">Mis tareas</h2>
              <TareasPanel tareas={tareas} />
            </section>
          </div>

          <div className="g2">
            {resumen.embudos.map((e) => {
              const max = Math.max(1, ...e.etapas.map((x) => x.cantidad));
              const primeraCierre = e.etapas.findIndex((x) => x.resultado !== 'abierta');
              return (
                <section key={e.clave} className="card" aria-labelledby={`t-${e.clave}`}>
                  <h2 id={`t-${e.clave}`}>
                    <Link className="ln2" href={`/${e.clave}`}>
                      {e.nombre}
                    </Link>
                  </h2>
                  <p className="note">Oportunidades creadas en los últimos 30 días que llegaron a cada etapa.</p>
                  {e.etapas.map((x, i) => (
                    <div key={x.etapa}>
                      {i === primeraCierre && <div className="fr-sep" />}
                      <div className="fr">
                        <span>{x.etapa}</span>
                        <span className="ft" aria-hidden="true">
                          <span className={`fb${x.cantidad === 0 ? ' cero' : ''}${x.resultado === 'ganada' ? ' gan' : x.resultado === 'perdida' ? ' per' : ''}`} style={{ width: `${(x.cantidad / max) * 100}%`, display: x.cantidad === 0 ? 'none' : 'block' }} />
                        </span>
                        <span className="fc">{x.cantidad}</span>
                      </div>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
      {revisar && <ParaRevisar filas={revisar.filas} total={revisar.total} dias={revisar.dias} hoy={enArgentina(ahora).fecha} verResponsable={tienePermiso(u, 'reportes.ver')} />}
      {(vistas || sinOferta) && (
        <div className="g2 reportes-sitio">
          {vistas && <MasVistas filas={vistas.filas} />}
          {sinOferta && <DemandaSinOferta filas={sinOferta.filas} total={sinOferta.total} />}
        </div>
      )}
    </>
  );
}
