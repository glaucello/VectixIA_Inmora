'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { LARGOS_PROPIEDAD as L, NOMBRE_ESTADO, pidePublicar, TRANSICIONES, type EstadoPropiedad } from '@/dominio/propiedades';
import { post } from '@/lib/api';

/** Botones con los estados a los que puede pasar (según el ciclo y los permisos), con motivo para la baja. */
export function CambiarEstado(p: { id: number; estado: EstadoPropiedad; puedePublicar: boolean; puedeBaja: boolean; motivosBaja: { id: number; nombre: string }[] }) {
  const router = useRouter();
  const f = useEnvio();
  const [destino, setDestino] = useState<EstadoPropiedad | null>(null);
  const opciones = TRANSICIONES[p.estado].filter((e) => (e === 'baja' ? p.puedeBaja : pidePublicar(p.estado, e) ? p.puedePublicar : true));
  if (!opciones.length) return null;
  const texto = (e: EstadoPropiedad) => (pidePublicar(p.estado, e) ? (p.estado === 'baja' || p.estado === 'borrador' || p.estado.startsWith('pendiente') ? 'Publicar' : 'Volver a publicar') : e === 'baja' ? 'Dar de baja' : `Pasar a ${NOMBRE_ESTADO[e].toLowerCase()}`);

  return (
    <>
      <div className="acciones" role="group" aria-label="Cambiar estado">
        {opciones.map((e) => (
          <button key={e} type="button" className={pidePublicar(p.estado, e) ? 'btn sm dk' : 'btn sm'} onClick={() => (f.limpiar(), setDestino(e))}>
            {texto(e)}
          </button>
        ))}
      </div>
      <Dialogo abierto={destino !== null} titulo={destino ? `${texto(destino)}: ${NOMBRE_ESTADO[p.estado]} → ${NOMBRE_ESTADO[destino]}` : ''} onCerrar={() => setDestino(null)}>
        {destino && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void f.enviar(async () => {
                await post(`/api/v1/propiedades/${p.id}/estado`, { estado: destino, motivoId: Number(d.get('motivoId')) || null, comentario: String(d.get('comentario') ?? '').trim() || null });
                setDestino(null);
                router.refresh();
              });
            }}
          >
            {destino === 'baja' && (
              <Campo tipo="select" etiqueta="Motivo de la baja" nombre="motivoId" required defaultValue="" opciones={[{ valor: '', texto: 'Elegí un motivo' }, ...p.motivosBaja.map((m) => ({ valor: String(m.id), texto: m.nombre }))]} />
            )}
            {pidePublicar(p.estado, destino) && <p className="note">Al publicarla, las operaciones marcadas para el portal se van a ver ahí (cuando el portal esté en marcha).</p>}
            <Campo tipo="area" etiqueta="Comentario (opcional)" nombre="comentario" maxLength={L.comentario} rows={3} />
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setDestino(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : 'Confirmar'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>
    </>
  );
}
