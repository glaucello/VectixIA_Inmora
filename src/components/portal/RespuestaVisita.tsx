'use client';

import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { AvisoError } from '@/components/ui/Formulario';
import { NOMBRE_ESTADO_VISITA, type VisitaPublica } from '@/dominio/agenda';
import { mensajeError, post } from '@/lib/api';

function Chip({ estado }: { estado: VisitaPublica['estado'] }) {
  if (estado === 'confirmada') return <EstadoChip tipo="positivo">Confirmada</EstadoChip>;
  if (estado === 'cancelada' || estado === 'ausente') return <EstadoChip tipo="negativo">{NOMBRE_ESTADO_VISITA[estado]}</EstadoChip>;
  if (estado === 'realizada') return <EstadoChip tipo="en-curso">Realizada</EstadoChip>;
  return <EstadoChip tipo="pendiente">Falta que confirmes</EstadoChip>;
}

export function RespuestaVisita({ token, inicial, inmobiliaria }: { token: string; inicial: VisitaPublica; inmobiliaria: string }) {
  const [v, setV] = useState(inicial);
  const [enviando, setEnviando] = useState<'confirmar' | 'cancelar' | null>(null);
  const [seguro, setSeguro] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function responder(accion: 'confirmar' | 'cancelar') {
    setEnviando(accion);
    setError(null);
    try {
      const nueva = await post<VisitaPublica>(`/api/v1/portal/visitas/${token}`, { accion }, { sinRenovar: true });
      setV(nueva);
      setSeguro(false);
      setAviso(accion === 'confirmar' ? `Listo, ${inmobiliaria} ya sabe que vas.` : `Listo, avisamos a ${v.agente} que no vas a ir.`);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setEnviando(null);
    }
  }

  return (
    <section className="caja-enlace" aria-labelledby="t-visita">
      <p className="note">Hola, {v.nombre}</p>
      <h1 id="t-visita">Tu visita a {v.propiedad.titulo ?? v.propiedad.codigo}</h1>
      <dl className="datos-enlace">
        <div>
          <dt>Cuándo</dt>
          <dd>{v.cuando}</dd>
        </div>
        <div>
          <dt>Dónde</dt>
          <dd>{v.direccion ?? `${v.propiedad.zona}. Te pasamos la dirección exacta cuando confirmes.`}</dd>
        </div>
        <div>
          <dt>Te recibe</dt>
          <dd>{v.agente}</dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>
            <Chip estado={v.estado} />
          </dd>
        </div>
      </dl>
      <p className="note">Código de la propiedad: {v.propiedad.codigo}</p>

      <div role="status" aria-live="polite">
        {aviso && <p className="aviso-ok">{aviso}</p>}
      </div>
      {error && <AvisoError>{error}</AvisoError>}

      {v.puedeResponder && (
        <div className="acciones-enlace">
          {v.estado === 'solicitada' && (
            <button type="button" className="btn p" disabled={!!enviando} onClick={() => responder('confirmar')}>
              {enviando === 'confirmar' ? 'Confirmando…' : 'Confirmo que voy'}
            </button>
          )}
          {!seguro ? (
            <button type="button" className="btn" disabled={!!enviando} onClick={() => setSeguro(true)}>
              No voy a poder ir
            </button>
          ) : (
            <div className="confirmar-enlace">
              <p>¿Cancelamos la visita? Si querés otro día, después escribile a {v.agente}.</p>
              <button type="button" className="btn dk" disabled={!!enviando} onClick={() => responder('cancelar')}>
                {enviando === 'cancelar' ? 'Cancelando…' : 'Sí, cancelar la visita'}
              </button>
              <button type="button" className="btn" disabled={!!enviando} onClick={() => setSeguro(false)}>
                Volver
              </button>
            </div>
          )}
        </div>
      )}
      {!v.puedeResponder && v.estado === 'cancelada' && <p>La visita está cancelada. Si querés coordinar otra, comunicate con {inmobiliaria}.</p>}
    </section>
  );
}
