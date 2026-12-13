'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LlaveDia } from '@/dominio/app-agente';
import { mensajeError, post } from '@/lib/api';
import { FormDevolucion } from '../agenda/FormDevolucion';
import { AvisoError } from '../ui/Formulario';

interface Props {
  visitaId: number;
  /** Las que tiene la persona y puede devolver. */
  llaves: LlaveDia[];
  usuarioId: number;
}

/** Devolución a pantalla completa, para cargarla al salir de la visita. */
export function DevolucionVisita({ visitaId, llaves, usuarioId }: Props) {
  const router = useRouter();
  const [falla, setFalla] = useState<string | null>(null);
  const salir = () => {
    router.push('/hoy');
    router.refresh();
  };
  if (falla) {
    return (
      <div className="stk">
        <AvisoError>La devolución se guardó, pero no pudimos registrar la llave: {falla} Registrala desde Mi día.</AvisoError>
        <button type="button" className="btn p" onClick={salir}>
          Volver a Mi día
        </button>
      </div>
    );
  }
  return (
    <FormDevolucion
      visitaId={visitaId}
      textoVolver="Cancelar"
      onVolver={() => router.push('/hoy')}
      onListo={async (d) => {
        // La devolución ya quedó guardada: si falla la llave, se avisa sin pedir que la cargue otra vez.
        try {
          if (d.get('llave') === 'on') {
            for (const l of llaves) await post(`/api/v1/llaves/${l.id}/movimientos`, { tipo: 'devolucion', usuarioId, tercero: null, devolucionPrevista: null, comentario: null });
          }
        } catch (e) {
          setFalla(mensajeError(e));
          return;
        }
        salir();
      }}
    >
      {llaves.length > 0 && (
        <label className="chk">
          <input type="checkbox" name="llave" /> Ya devolví en la oficina {llaves.length === 1 ? `el llavero ${llaves[0]!.codigo}` : `los llaveros ${llaves.map((l) => l.codigo).join(', ')}`}
        </label>
      )}
    </FormDevolucion>
  );
}
