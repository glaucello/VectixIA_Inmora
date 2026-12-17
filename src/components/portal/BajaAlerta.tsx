'use client';

import { useState } from 'react';
import { api, mensajeError } from '@/lib/api';

export function BajaAlerta({ id, firma, nombre }: { id: number; firma: string; nombre: string }) {
  const [hecho, setHecho] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (hecho) return <p role="status">Listo: pausamos la alerta “{nombre}”. Si cambiás de idea, la reactivás desde tu cuenta.</p>;

  const pausar = async () => {
    setEnviando(true);
    setError(null);
    try {
      await api('/api/v1/portal/alertas/baja', { method: 'POST', sinRenovar: true, body: JSON.stringify({ a: id, f: firma }) });
      setHecho(true);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <p>¿Querés dejar de recibir los correos de la alerta “{nombre}”? Va a quedar pausada en tu cuenta.</p>
      {error && (
        <p role="alert" className="aviso-error">
          {error}
        </p>
      )}
      <button type="button" className="btn p" onClick={() => void pausar()} disabled={enviando}>
        {enviando ? 'Pausando…' : 'Dejar de recibirla'}
      </button>
    </>
  );
}
