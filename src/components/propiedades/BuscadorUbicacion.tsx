'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { IconoAviso } from '@/components/Iconos';
import { NOMBRE_TIPO_UBICACION, type Ubicacion } from '@/dominio/maestros';
import { api } from '@/lib/api';

/**
 * Autocompletar de ubicaciones (combobox accesible): se escribe "Palermo", se elige "Palermo, CABA".
 * Solo ofrece las activas y nunca una provincia sola.
 */
export function BuscadorUbicacion({
  inicial,
  error,
  onCambio,
  etiqueta = 'Ubicación',
  opcional = false,
}: {
  inicial: { id: number; ruta: string } | null;
  error?: string;
  onCambio: (id: number | null, ruta?: string) => void;
  etiqueta?: string;
  opcional?: boolean;
}) {
  const id = useId();
  const [texto, setTexto] = useState(inicial?.ruta ?? '');
  const [elegida, setElegida] = useState(inicial);
  const [opciones, setOpciones] = useState<Ubicacion[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(0);
  const pedido = useRef(0);

  useEffect(() => {
    const t = texto.trim();
    if (t.length < 2 || t === elegida?.ruta) return;
    const n = ++pedido.current;
    const espera = setTimeout(async () => {
      try {
        const r = await api<{ ubicaciones: Ubicacion[] }>(`/api/v1/ubicaciones?q=${encodeURIComponent(t)}`);
        if (n !== pedido.current) return;
        setOpciones(r.ubicaciones.filter((u) => u.tipo !== 'provincia'));
        setActiva(0);
        setAbierto(true);
      } catch {
        if (n === pedido.current) setOpciones([]);
      }
    }, 200);
    return () => clearTimeout(espera);
  }, [texto, elegida]);

  const elegir = (u: Ubicacion) => {
    setElegida({ id: u.id, ruta: u.ruta });
    setTexto(u.ruta);
    setAbierto(false);
    onCambio(u.id, u.ruta);
  };
  const visible = abierto && texto.trim().length >= 2 && texto !== elegida?.ruta;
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
        required={!opcional}
        value={texto}
        placeholder="Barrio o localidad: Palermo, Pilar, Funes…"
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
        {elegida ? 'Elegida de la lista.' : 'Escribí al menos 2 letras y elegí de la lista.'}
      </span>
      {error && (
        <span id={`${id}-error`} className="error">
          <IconoAviso />
          {error}
        </span>
      )}
      {visible && (
        <ul id={`${id}-lista`} role="listbox" className="combo-lista" aria-label="Ubicaciones encontradas">
          {opciones.length === 0 && <li className="note">No hay ubicaciones con ese nombre.</li>}
          {opciones.map((u, i) => (
            <li
              key={u.id}
              id={`${id}-op-${u.id}`}
              role="option"
              aria-selected={i === activa}
              className={i === activa ? 'on' : undefined}
              onMouseDown={(e) => (e.preventDefault(), elegir(u))}
            >
              <b>{u.nombre}</b>
              <span className="note">
                {u.ruta.split(', ').slice(1).join(', ')} · {NOMBRE_TIPO_UBICACION[u.tipo]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
