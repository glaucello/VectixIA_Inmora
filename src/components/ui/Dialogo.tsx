'use client';

import { useEffect, useId, useRef } from 'react';

/**
 * Diálogo modal con el elemento <dialog> nativo: atrapa el foco, se cierra con Escape
 * y devuelve el foco al botón que lo abrió.
 */
export function Dialogo({
  abierto,
  titulo,
  onCerrar,
  ancho,
  children,
}: {
  abierto: boolean;
  titulo: string;
  onCerrar: () => void;
  /** Diálogo más ancho (p. ej. una tabla de permisos). */
  ancho?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  // Cuando lo cierra el código (abierto pasó a false), el evento "close" no es una cancelación del
  // usuario: si se tratara como tal, borraría el diálogo que la pantalla abre a continuación.
  const cierrePorCodigo = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) {
      cierrePorCodigo.current = true;
      d.close();
    }
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      className={ancho ? 'dlg ancho' : 'dlg'}
      aria-labelledby={idTitulo}
      onClose={() => {
        if (cierrePorCodigo.current) cierrePorCodigo.current = false;
        else onCerrar();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
    >
      {abierto && (
        <>
          <h2 id={idTitulo} style={{ padding: '20px 20px 0' }}>
            {titulo}
          </h2>
          {children}
        </>
      )}
    </dialog>
  );
}
