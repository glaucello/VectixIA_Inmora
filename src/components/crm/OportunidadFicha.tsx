'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { NOMBRE_CANAL_ENVIO, NOMBRE_REACCION, type Enviada } from '@/dominio/agenda';
import { NOMBRE_OPERACION_OPORTUNIDAD, resumenBusqueda, type Embudo, type Etapa, type Oportunidad, type CambioOportunidad } from '@/dominio/crm';
import { mensajeError, post } from '@/lib/api';
import { AvisoError } from '../ui/Formulario';
import { ChipEtapa, ChipSla, fechaCorta, fechaHora, montoTexto } from './comun';
import { DialogoBusqueda, DialogoEditarOportunidad } from './DialogosFicha';
import { DialogoEnviar } from './DialogoEnviar';

function ChipReaccion({ e }: { e: Enviada }) {
  if (e.reaccion === 'pidio_visita') return <EstadoChip tipo="atencion">{NOMBRE_REACCION.pidio_visita}</EstadoChip>;
  if (e.reaccion === 'me_interesa') return <EstadoChip tipo="positivo">{NOMBRE_REACCION.me_interesa}</EstadoChip>;
  if (e.reaccion === 'no_me_interesa') return <EstadoChip tipo="negativo">{NOMBRE_REACCION.no_me_interesa}</EstadoChip>;
  return e.vistaEn ? <EstadoChip tipo="en-curso">La vio</EstadoChip> : <EstadoChip tipo="pendiente">Sin abrir</EstadoChip>;
}

/** Una oportunidad en la ficha 360: etapa, responsable, próxima acción, qué busca e historial. */
export function OportunidadFicha({
  o,
  embudo,
  equipo,
  tipos,
  ahora,
  onMover,
  onInteraccion,
  onVisita,
  contacto,
}: {
  o: Oportunidad & { historial: CambioOportunidad[]; enviadas: Enviada[] };
  embudo: Embudo;
  equipo: { id: number; nombre: string }[];
  tipos: { id: number; nombre: string }[];
  ahora: Date;
  onMover: (etapa: Etapa) => void;
  onInteraccion: () => void;
  /** Agendar una visita en esta oportunidad (si puede gestionar visitas). */
  onVisita: (() => void) | null;
  contacto: { email: boolean; whatsapp: boolean };
}) {
  const router = useRouter();
  const [editar, setEditar] = useState(false);
  const [busqueda, setBusqueda] = useState(false);
  const [enviar, setEnviar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const abierta = o.etapa.resultado === 'abierta';
  const monto = montoTexto(o.monto, o.moneda);
  const accionVencida = o.proximaAccionEn !== null && new Date(o.proximaAccionEn) < ahora;

  async function asignar(valor: string) {
    setError(null);
    setGuardando(true);
    try {
      await post(`/api/v1/oportunidades/${o.id}/responsable`, { responsableId: valor ? Number(valor) : null });
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <article id={`op-${o.id}`} className={`card op-ficha${abierta ? '' : ' cerrada'}`} aria-labelledby={`op-${o.id}-t`}>
      <header>
        <div>
          <h3 id={`op-${o.id}-t`}>
            {embudo.nombre}: {NOMBRE_OPERACION_OPORTUNIDAD[o.operacion]}
          </h3>
          <p className="note">
            {o.propiedad ? (
              <>
                Consultó por{' '}
                <Link className="ln2" href={`/propiedades/${o.propiedad.id}`}>
                  {o.propiedad.codigo}
                </Link>
                {o.titulo ? ` · ${o.titulo}` : ''}
              </>
            ) : (
              (o.titulo ?? 'Sin propiedad asociada')
            )}
          </p>
        </div>
        <ChipEtapa etapa={o.etapa} />
      </header>

      {error && <AvisoError>{error}</AvisoError>}
      {o.sla && (
        <div className="row">
          <ChipSla sla={o.sla} ahora={ahora} />
          {o.puede.editar && (
            <button type="button" className="linkbtn" onClick={onInteraccion}>
              Registrar el primer contacto
            </button>
          )}
        </div>
      )}
      {o.etapa.resultado === 'perdida' && (
        <p className="note">
          Motivo: <b>{o.motivoPerdida ?? 'sin motivo'}</b>
          {o.detallePerdida ? ` · ${o.detallePerdida}` : ''}
        </p>
      )}

      <dl className="dl">
        <dt>Responsable</dt>
        <dd>
          {o.puede.asignar && abierta ? (
            <select aria-label="Responsable" className="sel-chico" value={o.responsable?.id ?? ''} disabled={guardando} onChange={(e) => void asignar(e.target.value)}>
              <option value="">Sin responsable</option>
              {equipo.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          ) : (
            (o.responsable?.nombre ?? 'Sin responsable')
          )}
        </dd>
        {monto && (
          <>
            <dt>Monto estimado</dt>
            <dd>{monto}</dd>
          </>
        )}
        <dt>Próxima acción</dt>
        <dd className={accionVencida ? 'vencida' : undefined}>
          {o.proximaAccion ? (
            <>
              {accionVencida && <span className="sr-only">Vencida: </span>}
              {o.proximaAccion}
              {o.proximaAccionEn && ` · ${fechaHora(o.proximaAccionEn)}`}
            </>
          ) : (
            <span className="note">Sin definir</span>
          )}
        </dd>
        <dt>Primer contacto</dt>
        <dd>{o.primerContactoEn ? fechaHora(o.primerContactoEn) : <span className="note">Todavía no</span>}</dd>
        <dt>{abierta ? 'Creada' : 'Cerrada'}</dt>
        <dd>{fechaCorta(abierta ? o.creadoEn : (o.cerradaEn ?? o.actualizadoEn))}</dd>
        {o.embudo === 'demanda' && (
          <>
            <dt>Qué busca</dt>
            <dd>
              {o.busquedaActiva ? resumenBusqueda(o.busquedaActiva) : <span className="note">Sin cargar</span>}
              {o.busquedaActiva?.comentarios && <div className="note">{o.busquedaActiva.comentarios}</div>}
            </dd>
          </>
        )}
      </dl>

      {o.puede.editar && (
        <div className="acciones">
          <label className="sl">
            <span>Etapa</span>
            <select
              value=""
              onChange={(e) => {
                const destino = embudo.etapas.find((x) => x.id === Number(e.target.value));
                if (destino) onMover(destino);
              }}
            >
              <option value="">Mover a…</option>
              {embudo.etapas
                .filter((x) => x.id !== o.etapaId)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nombre}
                  </option>
                ))}
            </select>
          </label>
          <button type="button" className="btn sm" onClick={() => setEditar(true)}>
            Editar
          </button>
          {o.embudo === 'demanda' && (
            <button type="button" className="btn sm" onClick={() => setBusqueda(true)}>
              {o.busquedaActiva ? 'Editar qué busca' : 'Cargar qué busca'}
            </button>
          )}
          {o.embudo === 'demanda' && abierta && (
            <button type="button" className="btn sm" onClick={() => setEnviar(true)}>
              Enviar propiedades
            </button>
          )}
          {onVisita && abierta && (
            <button type="button" className="btn sm" onClick={onVisita}>
              Agendar visita
            </button>
          )}
        </div>
      )}

      {o.enviadas.length > 0 && (
        <details className="historial enviadas" open={o.enviadas.some((e) => e.reaccion !== 'sin_respuesta')}>
          <summary>Propiedades enviadas ({o.enviadas.length})</summary>
          <ul className="lista-simple">
            {o.enviadas.map((e) => (
              <li key={e.propiedad.id}>
                <Link className="ln2" href={`/propiedades/${e.propiedad.id}`}>
                  {e.propiedad.codigo}
                </Link>
                {e.propiedad.titulo ? ` · ${e.propiedad.titulo}` : ''} <ChipReaccion e={e} />
                <div className="note">
                  {NOMBRE_CANAL_ENVIO[e.canal] === 'Copiar enlace' ? 'Enlace' : NOMBRE_CANAL_ENVIO[e.canal]} · {fechaCorta(e.enviadaEn)}
                  {e.enviadaPor ? ` · ${e.enviadaPor}` : ''}
                  {e.reaccionEn ? ` · respondió ${fechaHora(e.reaccionEn)}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {o.historial.length > 0 && (
        <details className="historial">
          <summary>Historial ({o.historial.length})</summary>
          <ul className="tl">
            {o.historial.map((h, i) => (
              <li key={i}>
                <span className="d note">{fechaHora(h.en)}</span>
                <div>
                  {h.detalle}
                  {h.usuario && <span className="note"> · {h.usuario}</span>}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {o.puede.editar && <DialogoEditarOportunidad abierto={editar} onCerrar={() => setEditar(false)} o={o} />}
      {o.puede.editar && o.embudo === 'demanda' && <DialogoBusqueda abierto={busqueda} onCerrar={() => setBusqueda(false)} o={o} tipos={tipos} />}
      {o.puede.editar && o.embudo === 'demanda' && abierta && <DialogoEnviar abierto={enviar} onCerrar={() => setEnviar(false)} oportunidadId={o.id} contacto={contacto} />}
    </article>
  );
}
