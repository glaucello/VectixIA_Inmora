'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { IconoAviso } from '@/components/Iconos';
import { api } from '@/lib/api';

export interface Opcion {
  id: number;
  titulo: string;
  detalle: string;
}

/**
 * Autocompletar accesible (combobox) contra un endpoint que devuelve opciones: se escribe parte del
 * nombre o del código y se elige de la lista. Se usa para la persona y la propiedad de una visita.
 */
export function BuscadorOpcion({
  etiqueta,
  url,
  clave,
  inicial,
  onCambio,
  error,
  placeholder,
  autoFocus,
  aOpcion,
}: {
  etiqueta: string;
  /** URL con el texto buscado. */
  url: (q: string) => string;
  /** Propiedad de la respuesta que trae la lista. */
  clave: string;
  inicial: Opcion | null;
  onCambio: (o: Opcion | null) => void;
  error?: string;
  placeholder?: string;
  autoFocus?: boolean;
  /** Si la API no devuelve { id, titulo, detalle }, cómo convertir cada elemento. */
  aOpcion?: (x: Record<string, unknown>) => Opcion;
}) {
  const id = useId();
  const [texto, setTexto] = useState(inicial?.titulo ?? '');
  const [elegida, setElegida] = useState(inicial);
  const [opciones, setOpciones] = useState<Opcion[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(0);
  const pedido = useRef(0);

  useEffect(() => {
    const t = texto.trim();
    if (t.length < 2 || t === elegida?.titulo) return;
    const n = ++pedido.current;
    const espera = setTimeout(async () => {
      try {
        const r = await api<Record<string, Record<string, unknown>[]>>(url(t));
        if (n !== pedido.current) return;
        const lista = r[clave] ?? [];
        setOpciones(aOpcion ? lista.map(aOpcion) : (lista as unknown as Opcion[]));
        setActiva(0);
        setAbierto(true);
      } catch {
        if (n === pedido.current) setOpciones([]);
      }
    }, 220);
    return () => clearTimeout(espera);
  }, [texto, elegida, url, clave, aOpcion]);

  const elegir = (o: Opcion) => {
    setElegida(o);
    setTexto(o.titulo);
    setAbierto(false);
    onCambio(o);
  };
  const visible = abierto && texto.trim().length >= 2 && texto !== elegida?.titulo;
  const descr = [`${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ');

  return (
    <div className="fld combo">
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={visible}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={visible && opciones[activa] ? `${id}-op-${opciones[activa].id}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={descr}
        autoComplete="off"
        autoFocus={autoFocus}
        value={texto}
        placeholder={placeholder}
        onChange={(e) => {
          setTexto(e.target.value);
          if (elegida) {
            setElegida(null);
            onCambio(null);
          }
        }}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        onKeyDown={(e) => {
          if (!visible || !opciones.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiva((a) => Math.min(opciones.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiva((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            elegir(opciones[activa]!);
          } else if (e.key === 'Escape') setAbierto(false);
        }}
      />
      <span id={`${id}-ayuda`} className="ayuda">
        {elegida ? (elegida.detalle || 'Elegida de la lista.') : 'Escribí al menos 2 letras y elegí de la lista.'}
      </span>
      {error && (
        <span id={`${id}-error`} className="error">
          <IconoAviso />
          {error}
        </span>
      )}
      {visible && (
        <ul id={`${id}-lista`} role="listbox" className="combo-lista" aria-label={`${etiqueta}: resultados`}>
          {opciones.length === 0 && <li className="note">No hay resultados.</li>}
          {opciones.map((o, i) => (
            <li key={o.id} id={`${id}-op-${o.id}`} role="option" aria-selected={i === activa} className={i === activa ? 'on' : undefined} onMouseDown={(e) => (e.preventDefault(), elegir(o))}>
              <b>{o.titulo}</b>
              {o.detalle && <span className="note">{o.detalle}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
