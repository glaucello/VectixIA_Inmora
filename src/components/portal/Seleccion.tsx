'use client';

import { useState } from 'react';
import { AvisoError } from '@/components/ui/Formulario';
import { NOMBRE_REACCION, type ReaccionInteresado, type SeleccionPublica } from '@/dominio/agenda';
import { mensajeError, post } from '@/lib/api';
import { Tarjeta } from './Tarjeta';

const BOTONES: { r: ReaccionInteresado; texto: string }[] = [
  { r: 'me_interesa', texto: 'Me interesa' },
  { r: 'pidio_visita', texto: 'Quiero visitarla' },
  { r: 'no_me_interesa', texto: 'No es para mí' },
];

export function Seleccion({ token, s }: { token: string; s: SeleccionPublica }) {
  const [reacciones, setReacciones] = useState(() => new Map(s.propiedades.map((p) => [p.id, p.reaccion])));
  const [enviando, setEnviando] = useState<number | null>(null);
  const [error, setError] = useState<{ id: number; texto: string } | null>(null);

  async function reaccionar(id: number, r: ReaccionInteresado) {
    setEnviando(id);
    setError(null);
    try {
      await post(`/api/v1/portal/selecciones/${token}`, { propiedadId: id, reaccion: r }, { sinRenovar: true });
      setReacciones((m) => new Map(m).set(id, r));
    } catch (e) {
      setError({ id, texto: mensajeError(e) });
    } finally {
      setEnviando(null);
    }
  }

  const n = s.propiedades.length;
  return (
    <div className="pagina-seleccion">
      <header className="sel-cab">
        <h1>Hola, {s.nombre.split(' ')[0]}</h1>
        <p>
          {s.agente} te {n === 1 ? 'eligió esta propiedad' : `eligió estas ${n} propiedades`}. {n === 1 ? 'Contanos si te interesa' : 'Marcá las que te interesan'} y te contactamos.
        </p>
        {s.mensaje && <blockquote className="sel-mensaje">{s.mensaje}</blockquote>}
      </header>
      {n === 0 ? (
        <p className="note">Las propiedades de esta selección ya no están disponibles. Pedile a {s.agente} que te mande otras.</p>
      ) : (
        <ul className="grilla-tarjetas">
          {s.propiedades.map((p, i) => {
            const actual = reacciones.get(p.id) ?? 'sin_respuesta';
            return (
              <li key={p.id} className="sel-item">
                <Tarjeta t={p} prioridad={i < 3} />
                <div className="sel-reacciones" role="group" aria-label={`Tu opinión sobre ${p.titulo}`}>
                  {BOTONES.map((b) => (
                    <button key={b.r} type="button" className={`btn sm${actual === b.r ? ' activo' : ''}`} aria-pressed={actual === b.r} disabled={enviando === p.id} onClick={() => reaccionar(p.id, b.r)}>
                      {b.texto}
                    </button>
                  ))}
                </div>
                {actual !== 'sin_respuesta' && (
                  <p className="note sel-hecho" role="status">
                    {actual === 'pidio_visita' ? `Le avisamos a ${s.agente} para coordinar la visita.` : actual === 'me_interesa' ? `Le avisamos a ${s.agente}.` : NOMBRE_REACCION.no_me_interesa}
                  </p>
                )}
                {error?.id === p.id && <AvisoError>{error.texto}</AvisoError>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
