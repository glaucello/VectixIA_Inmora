'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { IconoCorazon } from '@/components/Iconos';
import { mensajeError } from '@/lib/api';
import { alternarFavorito, urlIngresar, useFavoritos } from './favoritos-cliente';

/**
 * Corazón para guardar la propiedad. Sin cuenta lleva a "Ingresar" y vuelve a la misma página.
 * `conTexto`: en la ficha dice "Guardar" / "Guardada"; en las tarjetas es solo el ícono.
 */
export function BotonFavorito({ id, titulo, conTexto = false }: { id: number; titulo: string; conTexto?: boolean }) {
  const router = useRouter();
  const f = useFavoritos();
  const [error, setError] = useState<string | null>(null);
  const guardada = f.ids.has(id);
  const etiqueta = guardada ? `Quitar ${titulo} de favoritos` : `Guardar ${titulo} en favoritos`;

  const tocar = () => {
    setError(null);
    if (!f.sesion) {
      router.push(urlIngresar());
      return;
    }
    alternarFavorito(id).catch((e) => setError(mensajeError(e)));
  };

  return (
    <>
      <button
        type="button"
        className={`favorito${conTexto ? ' con-texto btn' : ''}`}
        aria-pressed={f.sesion ? guardada : undefined}
        aria-label={conTexto ? undefined : etiqueta}
        title={f.cargado && !f.sesion ? 'Ingresá para guardarla' : undefined}
        onClick={tocar}
        disabled={!f.cargado}
      >
        <IconoCorazon tam={conTexto ? 18 : 20} fill={guardada ? 'currentColor' : 'none'} />
        {conTexto && <span>{guardada ? 'Guardada' : 'Guardar'}</span>}
      </button>
      {error && (
        <span role="alert" className="favorito-error">
          {error}
        </span>
      )}
    </>
  );
}
