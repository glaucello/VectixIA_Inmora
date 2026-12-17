'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FRECUENCIAS, NOMBRE_FRECUENCIA, type Alerta, type Frecuencia } from '@/dominio/cuenta-buscador';
import { api, mensajeError } from '@/lib/api';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' });

/** Alertas por correo: frecuencia, pausar o reactivar, ver resultados y borrar. */
export function MisAlertas({ alertas }: { alertas: Alerta[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<number | null>(null);
  const [confirmar, setConfirmar] = useState<number | null>(null);

  if (!alertas.length) {
    return (
      <div className="vacio-cuenta">
        <p>No tenés alertas. Buscá lo que querés y tocá “Crear alerta”: te escribimos cuando se publique algo así.</p>
        <Link href="/buscar" className="btn p">
          Ir al buscador
        </Link>
      </div>
    );
  }

  const cambiar = async (id: number, accion: () => Promise<unknown>) => {
    setError(null);
    setOcupada(id);
    try {
      await accion();
      setConfirmar(null);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupada(null);
    }
  };
  const patch = (id: number, d: { frecuencia?: Frecuencia; activa?: boolean }) =>
    cambiar(id, () => api(`/api/v1/portal/alertas/${id}`, { method: 'PATCH', sinRenovar: true, body: JSON.stringify(d) }));

  return (
    <>
      {error && (
        <p role="alert" className="aviso-error">
          {error}
        </p>
      )}
      <ul className="lista-alertas">
        {alertas.map((a) => (
          <li key={a.id} className={a.activa ? undefined : 'pausada'}>
            <div>
              <h3>
                {a.nombre}
                {!a.activa && <span className="chip alt">Pausada</span>}
              </h3>
              {a.descripcion !== a.nombre && <p className="note">{a.descripcion}</p>}
              <p className="note">{a.ultimoEnvio ? `Último aviso: ${fecha(a.ultimoEnvio)}.` : `Creada el ${fecha(a.creadaEn)}. Todavía no hubo novedades.`}</p>
              <Link href={a.enlace} className="ln2">
                Ver lo publicado ahora
              </Link>
            </div>
            <div className="alerta-acciones">
              <label className="sl">
                Frecuencia
                <select value={a.frecuencia} disabled={ocupada === a.id} onChange={(e) => void patch(a.id, { frecuencia: e.target.value as Frecuencia })}>
                  {FRECUENCIAS.map((f) => (
                    <option key={f} value={f}>
                      {NOMBRE_FRECUENCIA[f]}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn sm" disabled={ocupada === a.id} onClick={() => void patch(a.id, { activa: !a.activa })}>
                {a.activa ? 'Pausar' : 'Reactivar'}
              </button>
              {confirmar === a.id ? (
                <span className="row">
                  <button type="button" className="btn sm peligro" disabled={ocupada === a.id} onClick={() => void cambiar(a.id, () => api(`/api/v1/portal/alertas/${a.id}`, { method: 'DELETE', sinRenovar: true }))}>
                    Sí, borrarla
                  </button>
                  <button type="button" className="btn sm" onClick={() => setConfirmar(null)}>
                    No
                  </button>
                </span>
              ) : (
                <button type="button" className="btn sm" onClick={() => setConfirmar(a.id)}>
                  Borrar
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
