'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { aQuery, type FiltrosPortal } from '@/dominio/portal-busqueda';
import type { Operacion } from '@/dominio/propiedades';
import { CampoUbicacion, type UbicacionElegida } from './CampoUbicacion';

const OPS: [Operacion, string][] = [
  ['venta', 'Comprar'],
  ['alquiler', 'Alquilar'],
  ['alquiler_temporario', 'Temporario'],
];

/** Buscador de la portada: operación, lugar, tipo y precio máximo. Lleva a /buscar con los filtros en la URL. */
export function BuscadorInicio({ tipos }: { tipos: { slug: string; nombre: string }[] }) {
  const router = useRouter();
  const [op, setOp] = useState<Operacion>('venta');
  const [ubic, setUbic] = useState<UbicacionElegida | null>(null);
  const moneda = op === 'venta' ? 'USD' : 'ARS';

  return (
    <form
      className="buscador"
      role="search"
      aria-label="Buscar propiedades"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const max = Number(String(d.get('max') ?? '').replace(/\D/g, '')) || undefined;
        const f: FiltrosPortal = { operacion: op, ubicacion: ubic?.id, tipo: String(d.get('tipo') ?? '') || undefined, precioMax: max, moneda: max ? moneda : undefined };
        router.push(`/buscar${aQuery(f)}`);
      }}
    >
      <fieldset className="seg-op">
        <legend className="sr-only">Operación</legend>
        {OPS.map(([v, t]) => (
          <label key={v} className={op === v ? 'on' : ''}>
            <input type="radio" name="op" value={v} checked={op === v} onChange={() => setOp(v)} />
            {t}
          </label>
        ))}
      </fieldset>
      <div className="buscador-campos">
        <CampoUbicacion inicial={null} onCambio={setUbic} />
        <label className="sl">
          Tipo
          <select name="tipo" defaultValue="">
            <option value="">Todos</option>
            {tipos.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="sl">
          Precio hasta ({moneda === 'USD' ? 'USD' : '$'})
          <input name="max" inputMode="numeric" autoComplete="off" placeholder={op === 'venta' ? '150.000' : '800.000'} />
        </label>
        <button type="submit" className="btn p">
          Buscar propiedades
        </button>
      </div>
    </form>
  );
}
