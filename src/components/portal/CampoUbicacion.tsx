'use client';

import { useEffect, useId, useRef, useState } from 'react';

export interface UbicacionElegida {
  id: number;
  ruta: string;
}
interface Opcion extends UbicacionElegida {
  tipo: string;
  /** Propiedades publicadas en el lugar; null cuando se ofrecen todos los lugares. */
  cantidad: number | null;
}

/**
 * Autocompletar de barrio o localidad (patrón combobox de ARIA): flechas para recorrer, Enter para
 * elegir, Escape para cerrar. Solo ofrece lugares con propiedades publicadas, con cuántas hay.
 */
export function CampoUbicacion({
  inicial,
  onCambio,
  etiqueta = 'Barrio o localidad',
  todas = false,
  error,
}: {
  inicial: UbicacionElegida | null;
  onCambio: (u: UbicacionElegida | null) => void;
  etiqueta?: string;
  /** Ofrece todos los lugares (para cargar una propiedad), no solo los que tienen oferta. */
  todas?: boolean;
  error?: string;
}) {
  const id = useId();
  const [texto, setTexto] = useState(inicial?.ruta ?? '');
  const [opciones, setOpciones] = useState<Opcion[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const [buscando, setBuscando] = useState(false);
  // Texto de la ubicación ya elegida: no se vuelve a buscar (si no, la lista se reabre al elegir).
  const [elegida, setElegida] = useState(inicial?.ruta ?? null);
  const pedido = useRef<AbortController | null>(null);
  const lista = `${id}-lista`;

  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2 || q === elegida) return;
    const t = setTimeout(async () => {
      pedido.current?.abort();
      const c = new AbortController();
      pedido.current = c;
      setBuscando(true);
      try {
        const r = await fetch(`/api/v1/portal/ubicaciones?q=${encodeURIComponent(q)}${todas ? '&todas=1' : ''}`, { signal: c.signal });
        if (r.ok) {
          const d = (await r.json()) as { ubicaciones: Opcion[] };
          setOpciones(d.ubicaciones);
          setActiva(d.ubicaciones.length ? 0 : -1);
          setAbierto(true);
        }
      } catch {
        // Cancelado por una tecla nueva, o sin conexión: se deja como estaba.
      } finally {
        if (pedido.current === c) setBuscando(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [texto, elegida, todas]);

  function elegir(o: Opcion) {
    setElegida(o.ruta);
    setTexto(o.ruta);
    setAbierto(false);
    setOpciones([]);
    onCambio({ id: o.id, ruta: o.ruta });
  }

  const corto = texto.trim().length < 2;
  const visibles = corto || texto === elegida ? [] : opciones;
  const sinResultados = abierto && !buscando && texto.trim().length >= 2 && visibles.length === 0 && texto !== elegida;

  return (
    <div className="combo">
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={abierto && visibles.length > 0}
        aria-controls={lista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && activa >= 0 ? `${id}-op-${activa}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        placeholder="Ej.: Palermo, City Bell, Gonnet"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          if (elegida !== null) {
            setElegida(null);
            onCambio(null);
          }
        }}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        onFocus={() => visibles.length && setAbierto(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && visibles.length) {
            e.preventDefault();
            setAbierto(true);
            setActiva((a) => (a + 1) % visibles.length);
          } else if (e.key === 'ArrowUp' && visibles.length) {
            e.preventDefault();
            setActiva((a) => (a <= 0 ? visibles.length - 1 : a - 1));
          } else if (e.key === 'Enter' && abierto && activa >= 0 && visibles[activa]) {
            e.preventDefault();
            elegir(visibles[activa]);
          } else if (e.key === 'Escape') setAbierto(false);
        }}
      />
      <ul id={lista} role="listbox" aria-label="Ubicaciones" hidden={!abierto || visibles.length === 0}>
        {visibles.map((o, i) => (
          // El foco queda en el campo; se elige con el mouse sin que el blur cierre la lista antes.
          <li key={o.id} id={`${id}-op-${i}`} role="option" aria-selected={i === activa} onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(o)}>
            <span>{o.ruta}</span>
            {o.cantidad !== null && <span className="note">{o.cantidad === 1 ? '1 propiedad' : `${o.cantidad} propiedades`}</span>}
          </li>
        ))}
      </ul>
      <span className="sr-only" role="status">
        {sinResultados ? (todas ? 'No encontramos ese lugar.' : 'No hay propiedades publicadas en ese lugar.') : abierto && visibles.length ? `${visibles.length} lugares encontrados.` : ''}
      </span>
      {error && (
        <span id={`${id}-error`} className="error">
          {error}
        </span>
      )}
      {sinResultados && <span className="note">{todas ? 'No encontramos ese lugar. Probá con el barrio o la localidad.' : 'No hay propiedades publicadas en ese lugar.'}</span>}
    </div>
  );
}
