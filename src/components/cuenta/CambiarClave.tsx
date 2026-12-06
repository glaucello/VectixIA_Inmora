'use client';

import { useState } from 'react';
import { post } from '@/lib/api';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

/** Cambio de la contraseña propia: pide la actual y cierra las otras sesiones abiertas. */
export function CambiarClave() {
  const { enviando, error, campos, enviar } = useEnvio();
  const [listo, setListo] = useState(false);
  const [noCoincide, setNoCoincide] = useState(false);

  const guardar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const f = new FormData(form);
    const nueva = String(f.get('nueva') ?? '');
    setListo(false);
    setNoCoincide(nueva !== String(f.get('repetida') ?? ''));
    if (nueva !== String(f.get('repetida') ?? '')) return;
    void enviar(async () => {
      await post('/api/v1/cuenta/clave', { actual: String(f.get('actual') ?? ''), nueva });
      form.reset();
      setListo(true);
    });
  };

  return (
    <section className="card">
      <header>
        <h2>Cambiar contraseña</h2>
      </header>
      <form method="post" onSubmit={guardar} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <AvisoError>{error}</AvisoError>}
        {listo && (
          <p role="status" style={{ margin: 0 }}>
            Contraseña cambiada. Cerramos tus sesiones en otros dispositivos.
          </p>
        )}
        <Campo etiqueta="Contraseña actual" nombre="actual" tipo="password" autoComplete="current-password" required error={campos.actual} />
        <Campo etiqueta="Contraseña nueva" nombre="nueva" tipo="password" autoComplete="new-password" required ayuda="Al menos 12 caracteres." error={campos.nueva} />
        <Campo
          etiqueta="Repetí la contraseña nueva"
          nombre="repetida"
          tipo="password"
          autoComplete="new-password"
          required
          error={noCoincide ? 'Las contraseñas no coinciden.' : undefined}
        />
        <div className="row">
          <button type="submit" className="btn p" disabled={enviando}>
            {enviando ? 'Guardando…' : 'Cambiar contraseña'}
          </button>
        </div>
      </form>
    </section>
  );
}
