'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api, post } from '@/lib/api';

interface Aviso {
  id: number;
  titulo: string;
  cuerpo: string | null;
  enlace: string | null;
  leida: boolean;
  creadoEn: string;
}

const CADA_MS = 60_000;
const cuando = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });

/**
 * Campana de avisos (consultas nuevas, plazos vencidos, tareas asignadas). Consulta cada minuto
 * solo si está a la vista y la pestaña está activa; al abrirla, marca todo como leído.
 */
export function Campana({ lugar }: { lugar: 'lateral' | 'superior' }) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const [abierta, setAbierta] = useState(false);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [sinLeer, setSinLeer] = useState(0);

  const cargar = useCallback(async () => {
    if (!raiz.current || raiz.current.offsetParent === null || document.hidden) return;
    try {
      const r = await api<{ lista: Aviso[]; sinLeer: number }>('/api/v1/notificaciones');
      setAvisos(r.lista);
      setSinLeer(r.sinLeer);
    } catch {
      // Sin conexión o sesión vencida: se reintenta en el próximo ciclo.
    }
  }, []);

  useEffect(() => {
    const t0 = setTimeout(() => void cargar(), 0);
    const t = setInterval(() => void cargar(), CADA_MS);
    const visible = () => void cargar();
    document.addEventListener('visibilitychange', visible);
    return () => (clearTimeout(t0), clearInterval(t), document.removeEventListener('visibilitychange', visible));
  }, [cargar]);

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: MouseEvent) => raiz.current && !raiz.current.contains(e.target as Node) && setAbierta(false);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierta(false);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => (document.removeEventListener('mousedown', fuera), document.removeEventListener('keydown', tecla));
  }, [abierta]);

  async function abrir() {
    const ahora = !abierta;
    setAbierta(ahora);
    if (ahora && sinLeer > 0) {
      setSinLeer(0);
      try {
        await post('/api/v1/notificaciones/leidas', { ids: null });
      } catch {
        // Si falla, la próxima consulta vuelve a mostrar el número.
      }
    }
  }

  return (
    <div className={`campana ${lugar}`} ref={raiz}>
      <button type="button" className="campana-btn" aria-expanded={abierta} aria-controls={id} onClick={() => void abrir()}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        <span className={lugar === 'lateral' ? 'lb' : 'sr-only'}>Avisos</span>
        {sinLeer > 0 && (
          <span className="n">
            {sinLeer > 99 ? '99+' : sinLeer}
            <span className="sr-only"> sin leer</span>
          </span>
        )}
      </button>
      {abierta && (
        <div className="pop-avisos" id={id} role="region" aria-label="Avisos">
          {avisos.length === 0 ? (
            <p className="note">No tenés avisos.</p>
          ) : (
            <ul>
              {avisos.map((a) => (
                <li key={a.id} className={a.leida ? undefined : 'nueva'}>
                  {a.enlace ? (
                    <Link href={a.enlace} onClick={() => setAbierta(false)}>
                      <b>{a.titulo}</b>
                    </Link>
                  ) : (
                    <b>{a.titulo}</b>
                  )}
                  {a.cuerpo && <span className="note">{a.cuerpo}</span>}
                  <span className="note">{cuando(a.creadoEn)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
