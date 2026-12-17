import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AutorizacionesPropiedad } from '@/components/propiedades/AutorizacionesPropiedad';
import { DocumentosPropiedad } from '@/components/propiedades/DocumentosPropiedad';
import { CambiarEstado } from '@/components/propiedades/CambiarEstado';
import { DuplicarPropiedad } from '@/components/propiedades/DuplicarPropiedad';
import { EstadoPropiedad } from '@/components/propiedades/EstadoPropiedad';
import { FormPropiedad } from '@/components/propiedades/FormPropiedad';
import { FotosPropiedad } from '@/components/propiedades/FotosPropiedad';
import { LlavesPropiedad } from '@/components/propiedades/LlavesPropiedad';
import { InteresadosPropiedad } from '@/components/propiedades/InteresadosPropiedad';
import { interesados as interesadosDe } from '@/server/servicios/matching';
import { ESTADOS_PORTAL } from '@/dominio/portal-busqueda';
import { PuntoPropiedad } from '@/components/propiedades/PuntoPropiedad';
import { RendimientoPropiedad } from '@/components/propiedades/RendimientoPropiedad';
import { TermometroPropiedad } from '@/components/propiedades/TermometroPropiedad';
import { termometroDe } from '@/server/servicios/termometro';
import { rendimiento } from '@/server/servicios/estadisticas';
import { TitularesPropiedad } from '@/components/propiedades/TitularesPropiedad';
import { direccionTexto, NOMBRE_ESTADO, NOMBRE_OPERACION, precioTexto, tituloPorDefecto } from '@/dominio/propiedades';
import { deLaPropiedad as autorizacionesDe } from '@/server/servicios/autorizaciones';
import { ErrorApp } from '@/server/servicios/errores';
import { deLaPropiedad as llavesDe } from '@/server/servicios/llaves';
import { leer } from '@/server/servicios/maestros';
import { listar as mediosDe } from '@/server/servicios/medios';
import { alcanceDe, tienePermiso } from '@/server/servicios/permisos';
import { claveMapa, ficha as fichaPublica } from '@/server/servicios/portal-busqueda';
import { agentes, detalle, type Detalle } from '@/server/servicios/propiedades';
import { documentosEquipo } from '@/server/servicios/propietarios';
import { deLaPropiedad as titularesDe } from '@/server/servicios/titulares';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Propiedad' };

const cuando = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Ficha de la propiedad en el backoffice: estado, datos editables e historial.
export default async function Pagina({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ creada?: string; copia?: string }> }) {
  const u = await requerirSesionPagina('propiedades.ver');
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  let d: Detalle;
  try {
    d = await detalle(u, Number(id));
  } catch (e) {
    if (e instanceof ErrorApp && e.estado === 404) notFound();
    throw e;
  }
  const [maestros, equipo, { creada, copia }, medios, llaves, titulares, autorizaciones, interesados, rend, documentos, term] = await Promise.all([
    leer(),
    agentes(u),
    searchParams,
    mediosDe(u, Number(id)),
    llavesDe(u, Number(id)),
    titularesDe(u, Number(id)),
    autorizacionesDe(u, Number(id)),
    interesadosDe(u, Number(id)),
    rendimiento(u, Number(id)),
    tienePermiso(u, 'propiedades.documentos') ? documentosEquipo(u, Number(id)) : null,
    termometroDe(u, Number(id)),
  ]);
  const x = d.propiedad;
  // El PDF sale de la ficha del portal: existe solo si está publicada.
  const publicada = (await fichaPublica(x.codigo)) !== null;
  const titulo = x.titulo ?? tituloPorDefecto(x);

  return (
    <>
      <div className="bar">
        <div>
          <p className="crumb">
            <Link href="/propiedades">Propiedades</Link> › {x.codigo}
          </p>
          <div className="ficha-cab">
            <h1 className="pt">{titulo}</h1>
            <EstadoPropiedad estado={x.estado} />
          </div>
          <p className="note">
            {x.codigo} · {x.tipo} · {x.ubicacion}
            {x.operaciones.length > 0 && ` · ${x.operaciones.map((o) => `${NOMBRE_OPERACION[o.operacion]} ${precioTexto(o)}`).join(' · ')}`}
          </p>
        </div>
        <div className="row">
          {publicada && (
            <a className="btn sm" href={`/api/v1/propiedades/${x.id}/pdf`} target="_blank" rel="noopener">
              Ficha en PDF
            </a>
          )}
          {tienePermiso(u, 'propiedades.crear') && <DuplicarPropiedad id={x.id} codigo={x.codigo} />}
          {d.puede.editar && <CambiarEstado id={x.id} estado={x.estado} puedePublicar={d.puede.publicar} puedeBaja={d.puede.baja} motivosBaja={maestros.motivos.filter((m) => m.tipo === 'baja_propiedad' && m.activo)} />}
        </div>
      </div>

      {copia && x.estado === 'borrador' && (
        <div className="aviso-ok" role="status">
          Propiedad {x.codigo} creada como copia de {copia.slice(0, 20)}, en borrador. Cambiá lo que sea distinto y cargá sus fotos.
        </div>
      )}

      {creada && x.estado === 'borrador' && (
        <div className="aviso-ok" role="status">
          Propiedad {x.codigo} creada como borrador. Revisá los datos y, cuando esté lista, pasala a revisión o publicala.
        </div>
      )}

      {x.origen === 'portal_propietario' && (x.estado === 'pendiente_revision' || x.estado === 'pendiente_tasacion') && (
        <div className="aviso" role="status">
          La cargó el propietario desde el sitio{x.estado === 'pendiente_tasacion' ? ' y pide que se la tasemos' : ''}. Revisá los datos, sumá las fotos y, cuando esté lista, publicala: le avisamos por correo.
        </div>
      )}

      <FotosPropiedad propiedadId={x.id} medios={medios} puedeEditar={d.puede.editar} titulo={titulo} />

      <div className="g2" style={{ alignItems: 'start' }}>
        <FormPropiedad
          key={x.actualizadoEn}
          propiedad={x}
          tipos={maestros.tipos}
          amenities={maestros.amenities}
          agentes={equipo}
          eligeCaptador={alcanceDe(u, 'propiedades.editar') !== 'propios' && d.puede.editar}
          puedePrecio={d.puede.precio}
          puedePublicar={d.puede.publicar}
          soloLectura={!d.puede.editar}
        />
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <PuntoPropiedad
            key={`${x.lat},${x.lon},${x.coordenadasConfirmadas}`}
            propiedadId={x.id}
            guardado={{ lat: x.lat, lon: x.lon }}
            confirmado={x.coordenadasConfirmadas}
            centroZona={d.centroZona}
            zona={x.ubicacion}
            direccion={direccionTexto({ ...x, piso: null, depto: null })}
            clave={claveMapa()}
            puedeEditar={d.puede.editar}
          />
          <TitularesPropiedad
            propiedadId={x.id}
            titulares={titulares.titulares}
            puedeEditar={titulares.puedeEditar}
            puedeVerPersonas={tienePermiso(u, 'personas.ver')}
            puedeCrearPersonas={tienePermiso(u, 'personas.editar')}
          />
          <AutorizacionesPropiedad
            propiedadId={x.id}
            autorizaciones={autorizaciones.autorizaciones}
            puedeEditar={autorizaciones.puedeEditar}
            puedeDocumentos={autorizaciones.puedeDocumentos}
            hoy={autorizaciones.hoy}
            operaciones={x.operaciones.map((o) => o.operacion)}
          />
          {documentos && <DocumentosPropiedad url={`/api/v1/propiedades/${x.id}/documentos`} documentos={documentos.documentos} puedeSubir={documentos.puedeSubir} enPortal={false} />}
          {interesados && (
            <InteresadosPropiedad interesados={interesados} publicada={(ESTADOS_PORTAL as readonly string[]).includes(x.estado) && x.operaciones.some((o) => o.publicada)} />
          )}
          <TermometroPropiedad estado={term.estado} explicacion={term.explicacion} umbrales={term.umbrales} comparaciones={term.comparaciones} sinComparar={term.sinComparar} sugerencias={term.sugerencias} />
          <RendimientoPropiedad dias={rend.dias} actual={rend.actual} anterior={rend.anterior} tasa={rend.tasa} publicada={publicada} />
          <LlavesPropiedad propiedadId={x.id} llaves={llaves.llaves} puedeGestionar={llaves.puedeGestionar} equipo={equipo} />
          <section className="card" aria-labelledby="h-estados">
            <h2 id="h-estados">Historial de estados</h2>
            <ol className="historial-prop">
              {d.estados.map((e) => (
                <li key={e.id}>
                  <b>{e.anterior ? `${NOMBRE_ESTADO[e.anterior]} → ${NOMBRE_ESTADO[e.nuevo]}` : `Creada (${NOMBRE_ESTADO[e.nuevo].toLowerCase()})`}</b>
                  {e.motivo && <div>Motivo: {e.motivo}</div>}
                  {e.comentario && <div>“{e.comentario}”</div>}
                  <div className="note">
                    {cuando(e.fecha)}
                    {e.usuario && ` · ${e.usuario}`}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section className="card" aria-labelledby="h-precios">
            <h2 id="h-precios">Historial de precios</h2>
            {d.precios.length === 0 ? (
              <p className="note">Sin precios cargados.</p>
            ) : (
              <ol className="historial-prop">
                {d.precios.map((c) => (
                  <li key={c.id}>
                    <b>{NOMBRE_OPERACION[c.operacion]}:</b>{' '}
                    {c.anterior === null ? 'precio inicial ' : `${precioTexto({ precio: c.anterior, moneda: c.monedaAnterior ?? c.monedaNueva, periodo: 'total', precioVisible: true })} → `}
                    {precioTexto({ precio: c.nuevo, moneda: c.monedaNueva, periodo: 'total', precioVisible: true })}
                    <div className="note">
                      {cuando(c.fecha)}
                      {c.usuario && ` · ${c.usuario}`}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="card" aria-labelledby="h-datos">
            <h2 id="h-datos">Datos de gestión</h2>
            <p className="note">
              Captador: {x.captador ?? 'sin captador'}
              {x.responsable && ` · Responsable: ${x.responsable}`}
              <br />
              Cargada el {cuando(x.creadoEn)} · Última modificación {cuando(x.actualizadoEn)}
              {x.publicadaEn && (
                <>
                  <br />
                  Publicada por primera vez el {cuando(x.publicadaEn)}
                </>
              )}
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
