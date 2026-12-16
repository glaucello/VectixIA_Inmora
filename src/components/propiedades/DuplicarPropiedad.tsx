'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, useEnvio } from '@/components/ui/Formulario';
import { post } from '@/lib/api';

/** Copia de la propiedad como borrador nuevo: para otra unidad del mismo edificio o un aviso parecido. */
export function DuplicarPropiedad({ id, codigo }: { id: number; codigo: string }) {
  const router = useRouter();
  const f = useEnvio();
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className="btn sm" onClick={() => (f.limpiar(), setAbierto(true))}>
        Duplicar
      </button>
      <Dialogo abierto={abierto} titulo={`Duplicar ${codigo}`} onCerrar={() => setAbierto(false)}>
        <p>Se crea una propiedad nueva en borrador, con código propio, para que cambies lo que sea distinto (piso, departamento, precio…).</p>
        <p className="note">
          Se copian los datos, las operaciones con su precio, los amenities, el punto del mapa y los titulares. No se copian las fotos, las
          llaves, las autorizaciones ni el historial.
        </p>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="acciones">
          <button type="button" className="btn" onClick={() => setAbierto(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn p"
            disabled={f.enviando}
            onClick={() =>
              void f.enviar(async () => {
                const r = await post<{ id: number; codigo: string }>(`/api/v1/propiedades/${id}/duplicar`, undefined);
                router.push(`/propiedades/${r.id}?copia=${encodeURIComponent(codigo)}`);
              })
            }
          >
            {f.enviando ? 'Duplicando…' : 'Duplicar'}
          </button>
        </div>
      </Dialogo>
    </>
  );
}
