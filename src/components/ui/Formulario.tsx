'use client';

import { useId, useState } from 'react';
import { ErrorApi, mensajeError } from '@/lib/api';
import { IconoAviso } from '../Iconos';

export function AvisoError({ children }: { children: React.ReactNode }) {
  return (
    <div className="aviso" role="alert">
      <IconoAviso />
      <span>{children}</span>
    </div>
  );
}

/** Estado común de un formulario: enviando, error general y errores por campo (de Zod en la API). */
export function useEnvio() {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});

  async function enviar(fn: () => Promise<void>) {
    setEnviando(true);
    setError(null);
    setCampos({});
    try {
      await fn();
    } catch (e) {
      setError(mensajeError(e));
      if (e instanceof ErrorApi && e.campos) {
        setCampos(Object.fromEntries(e.campos.map((c) => [c.campo, c.mensaje])));
      }
    } finally {
      setEnviando(false);
    }
  }

  return { enviando, error, campos, enviar, limpiar: () => (setError(null), setCampos({})) };
}

type PropsCampo = {
  etiqueta: string;
  nombre: string;
  error?: string;
  ayuda?: string;
} & (
  | ({ tipo?: 'texto' | 'email' | 'tel' | 'url' | 'date' | 'time' | 'datetime-local' | 'password' } & React.InputHTMLAttributes<HTMLInputElement>)
  | ({ tipo: 'area' } & React.TextareaHTMLAttributes<HTMLTextAreaElement>)
  | ({ tipo: 'select'; opciones: { valor: string; texto: string }[] } & React.SelectHTMLAttributes<HTMLSelectElement>)
);

/** Campo con etiqueta, ayuda y error asociados para lectores de pantalla. */
export function Campo(props: PropsCampo) {
  const id = useId();
  const { etiqueta, nombre, error, ayuda } = props;
  const descr = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const comunes = { id, name: nombre, 'aria-invalid': error ? true : undefined, 'aria-describedby': descr };

  let control: React.ReactNode;
  if (props.tipo === 'area') {
    const { tipo: _t, etiqueta: _e, nombre: _n, error: _er, ayuda: _a, ...resto } = props;
    control = <textarea {...resto} {...comunes} />;
  } else if (props.tipo === 'select') {
    const { tipo: _t, etiqueta: _e, nombre: _n, error: _er, ayuda: _a, opciones, ...resto } = props;
    control = (
      <select {...resto} {...comunes}>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    );
  } else {
    const { tipo, etiqueta: _e, nombre: _n, error: _er, ayuda: _a, ...resto } = props;
    control = <input type={tipo === 'texto' || !tipo ? 'text' : tipo} {...resto} {...comunes} />;
  }

  return (
    <div className="fld">
      <label htmlFor={id}>{etiqueta}</label>
      {control}
      {ayuda && (
        <span id={`${id}-ayuda`} className="ayuda">
          {ayuda}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="error">
          <IconoAviso />
          {error}
        </span>
      )}
    </div>
  );
}
