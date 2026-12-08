'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { tareaVencida, type Tarea } from '@/dominio/crm';
import { mensajeError, patch } from '@/lib/api';
import { AvisoError } from '../ui/Formulario';
import { fechaHora } from './comun';

/** "Lo que hay que resolver": tareas pendientes propias, con el botón para marcarlas hechas. */
export function TareasPanel({ tareas }: { tareas: Tarea[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<number | null>(null);
  const ahora = new Date();

  async function hecha(t: Tarea) {
    setError(null);
    setOcupada(t.id);
    try {
      await patch(`/api/v1/tareas/${t.id}`, { estado: 'hecha' });
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupada(null);
    }
  }

  if (tareas.length === 0) return <p className="note">No tenés tareas pendientes.</p>;
  return (
    <>
      {error && <AvisoError>{error}</AvisoError>}
      <ul className="tareas">
        {tareas.map((t) => {
          const vencida = tareaVencida(t, ahora);
          return (
            <li key={t.id} className={vencida ? 'vencida' : undefined}>
              <div>
                <b>{t.titulo}</b>
                <div className="note">
                  {t.persona && (
                    <>
                      <Link className="ln2" href={`/personas/${t.persona.id}${t.oportunidadId ? `#op-${t.oportunidadId}` : '#tareas'}`}>
                        {t.persona.nombre}
                      </Link>
                      {' · '}
                    </>
                  )}
                  {t.venceEn ? `${vencida ? 'Venció' : 'Vence'} ${fechaHora(t.venceEn)}` : 'Sin vencimiento'}
                </div>
                {t.origen === 'sla' && <EstadoChip tipo="negativo">Plazo de respuesta vencido</EstadoChip>}
              </div>
              <div className="acciones">
                <button type="button" className="btn sm" disabled={ocupada === t.id} onClick={() => void hecha(t)}>
                  {ocupada === t.id ? 'Guardando…' : 'Hecha'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
