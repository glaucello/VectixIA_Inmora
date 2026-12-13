'use client';

import { useRouter } from 'next/navigation';
import { devolucionPrevista, type LlaveDia } from '@/dominio/app-agente';
import { NOMBRE_ESTADO_LLAVE } from '@/dominio/medios';
import { post } from '@/lib/api';
import { IconoLlave } from '../Iconos';
import { AvisoError, useEnvio } from '../ui/Formulario';

const textoEstado = (l: LlaveDia) => (l.estado !== 'retirada' ? NOMBRE_ESTADO_LLAVE[l.estado].toLowerCase() : l.laTengo ? 'la tenés vos' : `la tiene ${l.quien ?? 'otra persona'}`);

interface Props {
  llaves: LlaveDia[];
  usuarioId: number;
  /** Cuándo termina la visita (para el plazo de devolución). */
  fin: string | null;
}

/** Llaveros de la propiedad: dónde están y registrar que la retiraste o la devolviste. */
export function LlavesDia({ llaves, usuarioId, fin }: Props) {
  const router = useRouter();
  const f = useEnvio();
  if (!llaves.length) return <p className="note">No hay llaves registradas en la oficina.</p>;
  const mover = (l: LlaveDia, tipo: 'retiro' | 'devolucion') =>
    f.enviar(async () => {
      const ahora = new Date();
      await post(`/api/v1/llaves/${l.id}/movimientos`, {
        tipo,
        usuarioId,
        tercero: null,
        devolucionPrevista: tipo === 'retiro' ? devolucionPrevista(fin ?? ahora.toISOString(), ahora) : null,
        comentario: null,
      });
      router.refresh();
    });
  return (
    <div className="llaves-dia">
      {llaves.map((l) => (
        <div key={l.id} className="llave-dia">
          <IconoLlave tam={18} />
          <span>
            Llavero <b>{l.codigo}</b>: {textoEstado(l)}
            {l.vencida && <b> (tendría que haber vuelto)</b>}
          </span>
          {l.puede.retirar && (
            <button type="button" className="btn sm" disabled={f.enviando} onClick={() => void mover(l, 'retiro')}>
              La retiré
            </button>
          )}
          {l.puede.devolver && l.laTengo && (
            <button type="button" className="btn sm" disabled={f.enviando} onClick={() => void mover(l, 'devolucion')}>
              La devolví
            </button>
          )}
        </div>
      ))}
      {f.error && <AvisoError>{f.error}</AvisoError>}
    </div>
  );
}
