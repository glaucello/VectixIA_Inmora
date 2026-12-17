'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import {
  NOMBRE_CANAL,
  NOMBRE_OPERACION_OPORTUNIDAD,
  NOMBRE_ORIGEN_PERSONA,
  NOMBRE_PRIORIDAD,
  NOMBRE_TIPO_CONSULTA,
  NOMBRE_TIPO_INTERACCION,
  nombreCompleto,
  tareaVencida,
  type Ficha,
  type Interaccion,
  type Tarea,
} from '@/dominio/crm';
import { numeroWhatsapp } from '@/dominio/telefono';
import { ChipVisita } from '../agenda/ChipVisita';
import { DetalleVisita, DialogoVisita } from '../agenda/DialogosVisita';
import type { Visita } from '@/dominio/agenda';
import { mensajeError, patch } from '@/lib/api';
import { AvisoError } from '../ui/Formulario';
import { fechaCorta, fechaHora } from './comun';
import { DialogoInteraccion, DialogoTarea } from './DialogosFicha';
import { FormularioPersona } from './FormularioPersona';
import { NuevaOportunidad } from './NuevaOportunidad';
import { OportunidadFicha } from './OportunidadFicha';
import { useMover } from './useMover';

const DOCUMENTO: Record<string, string> = { dni: 'DNI', cuit: 'CUIT', cuil: 'CUIL', pasaporte: 'Pasaporte', otro: 'Documento' };
const FINALIDAD: Record<string, string> = {
  tratamiento_datos: 'Uso de sus datos para responderle',
  comunicaciones_comerciales: 'Recibir novedades y propiedades',
};
const DIRECCION: Record<Interaccion['direccion'], string> = { entrante: 'de la persona', saliente: 'nuestra', interna: 'interna' };

/** Ficha 360 de una persona (boceto "Ficha 360"). */
export function Ficha360({ f, usuarioId, puedeAsignarPersona }: { f: Ficha; usuarioId: number; puedeAsignarPersona: boolean }) {
  const { persona: p } = f;
  const router = useRouter();
  const { mover, dialogos } = useMover(f.motivos);
  const [editar, setEditar] = useState(false);
  const [nueva, setNueva] = useState<'demanda' | 'captacion' | null>(null);
  const [interaccion, setInteraccion] = useState<{ op: number | null } | null>(null);
  const [tarea, setTarea] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [visita, setVisita] = useState<{ op: number | null; propiedad: { id: number; titulo: string; detalle: string } | null } | null>(null);
  const [detalle, setDetalle] = useState<Visita | null>(null);
  const [reprogramar, setReprogramar] = useState<Visita | null>(null);
  const ahora = new Date();
  const nombre = nombreCompleto(p);
  const wa = numeroWhatsapp(p.telefonoClave);
  const abiertas = f.oportunidades.filter((o) => o.etapa.resultado === 'abierta');
  const cerradas = f.oportunidades.filter((o) => o.etapa.resultado !== 'abierta');
  const editables = abiertas.filter((o) => o.puede.editar).map((o) => ({ id: o.id, texto: `${o.embudo === 'demanda' ? 'Demanda' : 'Captación'}: ${NOMBRE_OPERACION_OPORTUNIDAD[o.operacion]}` }));
  const pendientes = f.tareas.filter((t) => t.estado === 'pendiente');
  const crearOportunidad = f.puede.editar || f.puede.registrar;
  const persona = { id: p.id, nombre, detalle: [p.email, p.telefono].filter(Boolean).join(' · ') };
  const contacto = { email: !!p.email, whatsapp: !!wa };
  const proximas = f.visitas.filter((v) => new Date(v.fin) >= ahora || v.estado === 'solicitada' || v.estado === 'confirmada');
  const pasadas = f.visitas.filter((v) => !proximas.includes(v));

  async function cambiarTarea(t: Tarea, estado: 'hecha' | 'cancelada' | 'pendiente') {
    setAviso(null);
    try {
      await patch(`/api/v1/tareas/${t.id}`, { estado });
      router.refresh();
    } catch (e) {
      setAviso(mensajeError(e));
    }
  }

  return (
    <>
      <div className="bar">
        <div>
          <p className="note">
            <Link href="/personas" className="ln2">
              Personas
            </Link>
          </p>
          <h1 className="pt">{nombre}</h1>
          <p className="note">
            {NOMBRE_ORIGEN_PERSONA[p.origen]} · desde {fechaCorta(p.creadoEn)}
            {p.responsable ? ` · responsable: ${p.responsable}` : ' · sin responsable'}
          </p>
        </div>
        <div className="acciones">
          {wa && (
            <a className="btn" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          )}
          {p.telefono && (
            <a className="btn" href={`tel:${p.telefonoClave ?? p.telefono}`}>
              Llamar
            </a>
          )}
          {(f.puede.registrar || f.puede.editar) && (
            <button type="button" className="btn p" onClick={() => setInteraccion({ op: null })}>
              Registrar interacción
            </button>
          )}
        </div>
      </div>
      {aviso && <AvisoError>{aviso}</AvisoError>}

      <div className="ficha360">
        <div className="col-principal">
          <section aria-labelledby="t-oportunidades">
            <div className="titulo-seccion">
              <h2 id="t-oportunidades">Oportunidades</h2>
              {crearOportunidad && (
                <div className="acciones">
                  <button type="button" className="btn sm" onClick={() => setNueva('demanda')}>
                    + Busca propiedad
                  </button>
                  <button type="button" className="btn sm" onClick={() => setNueva('captacion')}>
                    + Quiere vender o alquilar
                  </button>
                </div>
              )}
            </div>
            {abiertas.length === 0 && <p className="note">No tiene oportunidades abiertas.</p>}
            {abiertas.map((o) => (
              <OportunidadFicha
                key={o.id}
                o={o}
                embudo={f.embudos.find((e) => e.clave === o.embudo)!}
                equipo={f.equipo}
                tipos={f.tipos}
                amenities={f.amenities}
                ahora={ahora}
                onMover={(etapa) => void mover({ id: o.id, nombre }, etapa)}
                onInteraccion={() => setInteraccion({ op: o.id })}
                onVisita={f.puede.visitas && o.embudo === 'demanda' ? () => setVisita({ op: o.id, propiedad: o.propiedad ? { id: o.propiedad.id, titulo: o.propiedad.codigo, detalle: '' } : null }) : null}
                contacto={contacto}
                tasacion={f.tasacion}
                usuarioId={usuarioId}
              />
            ))}
            {cerradas.length > 0 && (
              <details className="cerradas">
                <summary>Cerradas ({cerradas.length})</summary>
                {cerradas.map((o) => (
                  <OportunidadFicha
                    key={o.id}
                    o={o}
                    embudo={f.embudos.find((e) => e.clave === o.embudo)!}
                    equipo={f.equipo}
                    tipos={f.tipos}
                    amenities={f.amenities}
                    ahora={ahora}
                    onMover={(etapa) => void mover({ id: o.id, nombre }, etapa)}
                    onInteraccion={() => setInteraccion({ op: o.id })}
                    onVisita={null}
                    contacto={contacto}
                    usuarioId={usuarioId}
                  />
                ))}
              </details>
            )}
          </section>

          <section className="card" aria-labelledby="t-linea">
            <div className="titulo-seccion">
              <h2 id="t-linea">Línea de tiempo</h2>
            </div>
            {f.interacciones.length === 0 ? (
              <p className="note">Todavía no hay interacciones.</p>
            ) : (
              <ol className="tl" reversed>
                {f.interacciones.map((i) => (
                  <li key={i.id} className={i.tipo === 'sistema' ? 'sistema' : undefined}>
                    <span className="d note">{fechaHora(i.ocurrioEn)}</span>
                    <div>
                      <b>{i.tipo === 'nota' && i.direccion === 'entrante' ? 'Consulta' : NOMBRE_TIPO_INTERACCION[i.tipo]}</b>
                      {i.tipo !== 'sistema' && i.tipo !== 'nota' && <span className="note"> {DIRECCION[i.direccion]}</span>}
                      {(i.usuario || i.integracion) && <span className="note"> · {i.usuario ?? i.integracion}</span>}
                      {i.propiedad && (
                        <>
                          {' · '}
                          <Link className="ln2" href={`/propiedades/${i.propiedad.id}`}>
                            {i.propiedad.codigo}
                          </Link>
                        </>
                      )}
                      <p>{i.resumen}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="col-lateral">
          <section className="card" aria-labelledby="t-datos">
            <div className="titulo-seccion">
              <h2 id="t-datos">Datos</h2>
              {f.puede.editar && (
                <button type="button" className="btn sm" onClick={() => setEditar(true)}>
                  Editar
                </button>
              )}
            </div>
            <dl className="dl">
              <dt>Teléfono</dt>
              <dd>{p.telefono ?? <span className="note">Sin cargar</span>}</dd>
              <dt>Correo</dt>
              <dd>{p.email ? <a className="ln2" href={`mailto:${p.email}`}>{p.email}</a> : <span className="note">Sin cargar</span>}</dd>
              {p.documentoNro && (
                <>
                  <dt>{DOCUMENTO[p.documentoTipo ?? 'otro']}</dt>
                  <dd>{p.documentoNro}</dd>
                </>
              )}
              <dt>Cuenta en el sitio</dt>
              <dd>{p.cuentaPortal ? 'Sí' : 'No'}</dd>
              {p.notas && (
                <>
                  <dt>Notas</dt>
                  <dd style={{ whiteSpace: 'pre-line' }}>{p.notas}</dd>
                </>
              )}
            </dl>
            <h3 className="sub">Consentimientos</h3>
            {p.consentimientos.length === 0 ? (
              <p className="note">Sin registro. Se guarda cuando la persona envía un formulario.</p>
            ) : (
              <ul className="lista-simple">
                {p.consentimientos.map((c) => (
                  <li key={c.finalidad}>
                    {c.otorgado ? <EstadoChip tipo="positivo">Aceptó</EstadoChip> : <EstadoChip tipo="negativo">No aceptó</EstadoChip>} {FINALIDAD[c.finalidad] ?? c.finalidad}
                    <span className="note"> · {fechaCorta(c.en)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {f.puede.visitas && (
            <section className="card" id="visitas" aria-labelledby="t-visitas">
              <div className="titulo-seccion">
                <h2 id="t-visitas">Visitas</h2>
                <button type="button" className="btn sm" onClick={() => setVisita({ op: null, propiedad: null })}>
                  + Visita
                </button>
              </div>
              {f.visitas.length === 0 ? (
                <p className="note">No tiene visitas.</p>
              ) : (
                <ul className="lista-simple visitas">
                  {[...proximas].reverse().concat(pasadas).map((v) => (
                    <li key={v.id}>
                      <button type="button" className="linkbtn" onClick={() => setDetalle(v)}>
                        {fechaHora(v.inicio)} · {v.propiedad.codigo}
                      </button>
                      <div>
                        <ChipVisita v={v} ahora={ahora} />
                        {v.agente.id !== usuarioId && <span className="note"> · {v.agente.nombre}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="card" id="tareas" aria-labelledby="t-tareas">
            <div className="titulo-seccion">
              <h2 id="t-tareas">Tareas</h2>
              <button type="button" className="btn sm" onClick={() => setTarea(true)}>
                + Tarea
              </button>
            </div>
            {pendientes.length === 0 ? (
              <p className="note">No hay tareas pendientes.</p>
            ) : (
              <ul className="tareas">
                {pendientes.map((t) => {
                  const vencida = tareaVencida(t, ahora);
                  const mia = t.responsable.id === usuarioId || f.puede.tareaParaOtros;
                  return (
                    <li key={t.id} className={vencida ? 'vencida' : undefined}>
                      <div>
                        <b>{t.titulo}</b>
                        <div className="note">
                          {t.venceEn ? `${vencida ? 'Venció' : 'Vence'} ${fechaHora(t.venceEn)}` : 'Sin vencimiento'}
                          {t.responsable.id !== usuarioId && ` · ${t.responsable.nombre}`}
                          {t.prioridad !== 'normal' && ` · prioridad ${NOMBRE_PRIORIDAD[t.prioridad].toLowerCase()}`}
                        </div>
                        {t.origen === 'sla' && <EstadoChip tipo="negativo">Plazo de respuesta vencido</EstadoChip>}
                        {vencida && t.origen !== 'sla' && <EstadoChip tipo="atencion">Vencida</EstadoChip>}
                        {t.detalle && <p className="note">{t.detalle}</p>}
                      </div>
                      {mia && (
                        <div className="acciones">
                          <button type="button" className="btn sm" onClick={() => void cambiarTarea(t, 'hecha')}>
                            Hecha
                          </button>
                          <button type="button" className="linkbtn" onClick={() => void cambiarTarea(t, 'cancelada')}>
                            Cancelar
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {f.consultas.length > 0 && (
            <section className="card" aria-labelledby="t-consultas">
              <h2 id="t-consultas">Consultas recibidas</h2>
              <ul className="lista-simple">
                {f.consultas.map((c) => (
                  <li key={c.id}>
                    <b>{NOMBRE_TIPO_CONSULTA[c.tipo]}</b>
                    {c.propiedad && (
                      <>
                        {' · '}
                        <Link className="ln2" href={`/propiedades/${c.propiedad.id}`}>
                          {c.propiedad.codigo}
                        </Link>
                      </>
                    )}
                    <div className="note">
                      {NOMBRE_CANAL[c.canal]}
                      {c.integracion ? ` (${c.integracion})` : ''} · {fechaHora(c.en)}
                    </div>
                    {c.mensaje && <p className="recorte">{c.mensaje}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {f.propiedades.length > 0 && (
            <section className="card" aria-labelledby="t-propiedades">
              <h2 id="t-propiedades">Es titular de</h2>
              <ul className="lista-simple">
                {f.propiedades.map((x) => (
                  <li key={x.id}>
                    <Link className="ln2" href={`/propiedades/${x.id}`}>
                      {x.codigo}
                    </Link>
                    {x.titulo ? ` · ${x.titulo}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {dialogos}
      {f.puede.editar && <FormularioPersona abierto={editar} onCerrar={() => setEditar(false)} persona={p} equipo={f.equipo} puedeAsignar={puedeAsignarPersona} />}
      {nueva && <NuevaOportunidad abierto onCerrar={() => setNueva(null)} embudo={nueva} equipo={f.equipo} puedeAsignar={f.puede.tareaParaOtros} persona={persona} />}
      <DialogoInteraccion
        key={interaccion?.op ?? 'x'}
        abierto={interaccion !== null}
        onCerrar={() => setInteraccion(null)}
        personaId={p.id}
        oportunidades={editables}
        sinOportunidad={f.puede.editar}
        oportunidadInicial={interaccion?.op}
      />
      {visita && f.agenda && (
        <DialogoVisita
          abierto
          onCerrar={() => setVisita(null)}
          persona={{ id: p.id, titulo: nombre, detalle: persona.detalle }}
          oportunidadId={visita.op}
          propiedad={visita.propiedad}
          equipo={f.agenda.equipo}
          usuarioId={usuarioId}
          paraOtros={f.puede.tareaParaOtros}
          duracionMin={f.agenda.duracionMin}
        />
      )}
      {detalle && f.agenda && (
        <DetalleVisita
          visita={detalle}
          motivos={f.agenda.motivos}
          ahora={ahora}
          onCerrar={() => setDetalle(null)}
          onReprogramar={() => {
            setReprogramar(detalle);
            setDetalle(null);
          }}
        />
      )}
      {reprogramar && f.agenda && (
        <DialogoVisita abierto onCerrar={() => setReprogramar(null)} visita={reprogramar} equipo={f.agenda.equipo} usuarioId={usuarioId} paraOtros={f.puede.tareaParaOtros} duracionMin={f.agenda.duracionMin} />
      )}
      <DialogoTarea abierto={tarea} onCerrar={() => setTarea(false)} personaId={p.id} oportunidades={editables} equipo={f.equipo} usuarioId={usuarioId} paraOtros={f.puede.tareaParaOtros} />
    </>
  );
}
