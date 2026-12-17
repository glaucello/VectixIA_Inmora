'use client';

import { useState } from 'react';
import { NIVELES_INTERES, NOMBRE_INTERES } from '@/dominio/agenda';
import { patch } from '@/lib/api';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

/** Qué pasó en la visita: si fue, cuánto le interesó y la devolución. La usan la agenda y la app del agente. */
export function FormDevolucion({
  visitaId,
  onListo,
  onVolver,
  textoVolver = 'Volver',
  children,
}: {
  visitaId: number;
  /** Después de guardar; recibe el formulario por si la pantalla agregó campos propios. */
  onListo: (datos: FormData) => Promise<void> | void;
  onVolver: () => void;
  textoVolver?: string;
  /** Campos propios de la pantalla, antes de los botones. */
  children?: React.ReactNode;
}) {
  const f = useEnvio();
  const [estado, setEstado] = useState<'realizada' | 'ausente'>('realizada');

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    void f.enviar(async () => {
      await patch(`/api/v1/visitas/${visitaId}`, {
        accion: 'resultado',
        estado,
        interes: estado === 'realizada' && d.get('interes') ? Number(d.get('interes')) : null,
        notaInterna: s('notaInterna'),
        devolucion: estado === 'realizada' ? s('devolucion') : null,
        mostrarAlDueno: d.get('mostrarAlDueno') === 'on',
      });
      await onListo(d);
    });
  };

  return (
    <form method="post" onSubmit={enviar} noValidate className="form-devolucion">
      <div className="seg" role="group" aria-label="Qué pasó">
        <button type="button" className={estado === 'realizada' ? 'on' : undefined} aria-pressed={estado === 'realizada'} onClick={() => setEstado('realizada')}>
          Fue
        </button>
        <button type="button" className={estado === 'ausente' ? 'on' : undefined} aria-pressed={estado === 'ausente'} onClick={() => setEstado('ausente')}>
          No vino
        </button>
      </div>
      {estado === 'realizada' && (
        <fieldset className="interes" aria-describedby={f.campos.interes ? 'interes-error' : undefined}>
          <legend>¿Cuánto le interesó?</legend>
          {NIVELES_INTERES.map((n) => (
            <label key={n}>
              <input type="radio" name="interes" value={n} required />
              <span>
                <b>{n}</b> {NOMBRE_INTERES[n]}
              </span>
            </label>
          ))}
          {f.campos.interes && (
            <span id="interes-error" className="error">
              {f.campos.interes}
            </span>
          )}
        </fieldset>
      )}
      <Campo etiqueta="Nota interna" nombre="notaInterna" tipo="area" rows={2} maxLength={1000} ayuda="Solo la ve el equipo." error={f.campos.notaInterna} />
      {estado === 'realizada' && (
        <Campo etiqueta="Devolución para el propietario" nombre="devolucion" tipo="area" rows={3} maxLength={1000} ayuda="Sin datos del interesado: qué le pareció la propiedad." error={f.campos.devolucion} />
      )}
      {estado === 'realizada' && (
        <label className="check">
          <input type="checkbox" name="mostrarAlDueno" defaultChecked /> Mostrársela al propietario en su cuenta del sitio
        </label>
      )}
      {children}
      {f.error && <AvisoError>{f.error}</AvisoError>}
      <div className="acciones">
        <button type="button" className="btn" onClick={onVolver}>
          {textoVolver}
        </button>
        <button type="submit" className="btn p" disabled={f.enviando}>
          {f.enviando ? 'Guardando…' : 'Guardar devolución'}
        </button>
      </div>
    </form>
  );
}
