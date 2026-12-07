'use client';
/* eslint-disable @next/next/no-img-element -- fotos propias ya optimizadas (WebP en 3 tamaños) */

import { useEffect, useRef, useState } from 'react';
import { TAMANOS, urlMedio } from '@/dominio/medios';
import type { FotoPublica } from '@/dominio/portal-busqueda';

const srcSet = (id: number) => (['chica', 'media', 'grande'] as const).map((t) => `${urlMedio(id, t, true)} ${TAMANOS[t]}w`).join(', ');

/** Galería de la ficha: foto grande con anterior/siguiente, miniaturas y pantalla completa (flechas y Escape). */
export function Galeria({ fotos, titulo }: { fotos: FotoPublica[]; titulo: string }) {
  const [i, setI] = useState(0);
  const dialogo = useRef<HTMLDialogElement>(null);
  const n = fotos.length;
  const ir = (paso: number) => setI((x) => (x + paso + n) % n);
  const alt = (f: FotoPublica, k: number) => f.alt ?? `${titulo}, foto ${k + 1} de ${n}`;

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    const teclas = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') ir(1);
      if (e.key === 'ArrowLeft') ir(-1);
    };
    d.addEventListener('keydown', teclas);
    return () => d.removeEventListener('keydown', teclas);
  });

  if (n === 0) return <div className="galeria vacia">Sin fotos todavía</div>;
  const f = fotos[i]!;
  return (
    <section className="galeria" aria-roledescription="carrusel" aria-label="Fotos">
      <div className="galeria-principal">
        <button type="button" className="galeria-ampliar" onClick={() => dialogo.current?.showModal()} aria-label={`Ver en pantalla completa: ${alt(f, i)}`}>
          <img src={urlMedio(f.id, 'media', true)} srcSet={srcSet(f.id)} sizes="(max-width: 900px) 100vw, 760px" alt={alt(f, i)} width={1024} height={f.ancho && f.alto ? Math.round((1024 * f.alto) / f.ancho) : 768} fetchPriority="high" />
        </button>
        {n > 1 && (
          <>
            <button type="button" className="galeria-flecha ant" onClick={() => ir(-1)} aria-label="Foto anterior">
              ‹
            </button>
            <button type="button" className="galeria-flecha sig" onClick={() => ir(1)} aria-label="Foto siguiente">
              ›
            </button>
            <span className="cnt" aria-live="polite">
              {i + 1} / {n}
            </span>
          </>
        )}
      </div>
      {n > 1 && (
        <ul className="galeria-minis" aria-label="Miniaturas">
          {fotos.map((m, k) => (
            <li key={m.id}>
              <button type="button" aria-label={`Ver foto ${k + 1}`} aria-current={k === i ? 'true' : undefined} onClick={() => setI(k)}>
                <img src={urlMedio(m.id, 'chica', true)} alt="" width={120} height={90} loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <dialog ref={dialogo} className="galeria-completa" aria-label={`Fotos de ${titulo}`} onClick={(e) => e.target === e.currentTarget && dialogo.current?.close()}>
        <img src={urlMedio(f.id, 'grande', true)} alt={alt(f, i)} />
        <div className="galeria-completa-barra">
          {n > 1 && (
            <button type="button" className="btn" onClick={() => ir(-1)}>
              Anterior
            </button>
          )}
          <span>
            {i + 1} / {n}
          </span>
          {n > 1 && (
            <button type="button" className="btn" onClick={() => ir(1)}>
              Siguiente
            </button>
          )}
          <button type="button" className="btn dk" onClick={() => dialogo.current?.close()} autoFocus>
            Cerrar
          </button>
        </div>
      </dialog>
    </section>
  );
}
