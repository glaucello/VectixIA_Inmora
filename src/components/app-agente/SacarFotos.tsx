'use client';

import { useId, useState } from 'react';
import { useSubirFotos } from '@/components/propiedades/useSubirFotos';
import { AvisoError } from '@/components/ui/Formulario';
import { IconoCamara } from '../Iconos';

/** Abre la cámara del celular y sube la foto a la propiedad; también deja elegir varias de la galería. */
export function SacarFotos({ propiedadId, lugar }: { propiedadId: number; lugar: number }) {
  const id = useId();
  const { subir, progreso, errores } = useSubirFotos(propiedadId, lugar);
  const [subidas, setSubidas] = useState(0);
  const ocupado = progreso !== null;

  const elegir = async (campo: HTMLInputElement) => {
    const lista = [...(campo.files ?? [])];
    if (!lista.length) return;
    const n = await subir(lista);
    setSubidas((s) => s + n);
    campo.value = '';
  };

  if (lugar <= 0 && subidas === 0) return null;
  return (
    <div className="sacar-fotos">
      {lugar > 0 && (
        <div className="fila">
          <input id={`${id}-c`} className="sr-only" type="file" accept="image/*" capture="environment" disabled={ocupado} onChange={(e) => void elegir(e.currentTarget)} />
          <label htmlFor={`${id}-c`} className="btn" aria-disabled={ocupado || undefined}>
            <IconoCamara tam={20} /> Sacar foto
          </label>
          <input id={`${id}-g`} className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled={ocupado} onChange={(e) => void elegir(e.currentTarget)} />
          <label htmlFor={`${id}-g`} className="btn" aria-disabled={ocupado || undefined}>
            De la galería
          </label>
        </div>
      )}
      <div role="status">
        {progreso ? (
          <p className="note">
            Subiendo {Math.min(progreso.hechas + 1, progreso.total)} de {progreso.total}…
          </p>
        ) : subidas > 0 ? (
          <p className="note">
            {subidas === 1 ? 'Listo: se sumó 1 foto' : `Listo: se sumaron ${subidas} fotos`} a la propiedad, sin la ubicación GPS.
          </p>
        ) : null}
      </div>
      {errores.length > 0 && <AvisoError>{errores.join(' ')}</AvisoError>}
    </div>
  );
}
