'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Etapa } from '@/dominio/crm';
import { mensajeError, post } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

/**
 * Mover una oportunidad de etapa (tablero y ficha 360). Pasar a una etapa "perdida" pide el motivo
 * en un diálogo; el resto se mueve directo. El servidor vuelve a validar todo.
 */
export function useMover(motivos: { id: number; nombre: string }[]) {
  const router = useRouter();
  const [perder, setPerder] = useState<{ id: number; nombre: string; etapa: Etapa } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const f = useEnvio();

  async function mover(op: { id: number; nombre: string }, etapa: Etapa) {
    setAviso(null);
    if (etapa.resultado === 'perdida') {
      f.limpiar();
      setPerder({ ...op, etapa });
      return;
    }
    try {
      await post(`/api/v1/oportunidades/${op.id}/etapa`, { etapaId: etapa.id });
      setAnuncio(`${op.nombre} pasó a ${etapa.nombre}.`);
      router.refresh();
    } catch (e) {
      setAviso(mensajeError(e));
    }
  }

  const confirmarPerdida = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!perder) return;
    const d = new FormData(ev.currentTarget);
    void f.enviar(async () => {
      await post(`/api/v1/oportunidades/${perder.id}/etapa`, { etapaId: perder.etapa.id, motivoId: Number(d.get('motivoId')) || null, detalle: String(d.get('detalle') ?? '') || null });
      setAnuncio(`${perder.nombre}: oportunidad perdida.`);
      setPerder(null);
      router.refresh();
    });
  };

  const dialogos = (
    <>
      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>
      {aviso && (
        <div className="aviso-flotante" onClick={() => setAviso(null)}>
          <AvisoError>{aviso}</AvisoError>
        </div>
      )}
      <Dialogo abierto={perder !== null} titulo="Marcar como perdida" onCerrar={() => setPerder(null)}>
        {perder && (
          <form method="post" onSubmit={confirmarPerdida} noValidate>
            <p className="note">
              La oportunidad de <b>{perder.nombre}</b> sale del tablero. Queda en su ficha con el motivo.
            </p>
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <Campo etiqueta="Motivo" nombre="motivoId" tipo="select" required autoFocus error={f.campos.motivoId} opciones={[{ valor: '', texto: 'Elegí un motivo…' }, ...motivos.map((m) => ({ valor: String(m.id), texto: m.nombre }))]} />
            <Campo etiqueta="Detalle (opcional)" nombre="detalle" maxLength={300} error={f.campos.detalle} />
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setPerder(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn dk" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : 'Marcar perdida'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>
    </>
  );

  return { mover, dialogos };
}
