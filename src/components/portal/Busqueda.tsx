'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { aQuery, filtrosExtra, NOMBRE_ORDEN, ORDENES, type FiltrosPortal, type Orden, type TarjetaPortal, type Zona } from '@/dominio/portal-busqueda';
import { NOMBRE_OPERACION, OPERACIONES, type Operacion } from '@/dominio/propiedades';
import { CampoUbicacion, type UbicacionElegida } from './CampoUbicacion';
import { CrearAlerta } from './CrearAlerta';
import { MapaPortal } from './MapaPortal';
import { Tarjeta } from './Tarjeta';

interface Props {
  filtros: FiltrosPortal;
  ubicacion: UbicacionElegida | null;
  tarjetas: TarjetaPortal[];
  total: number;
  pagina: number;
  paginas: number;
  tipos: { slug: string; nombre: string }[];
  amenities: { clave: string; nombre: string }[];
  claveMapa: string | null;
  /** La búsqueda en palabras (para la alerta). */
  descripcion: string;
}

const num = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? '').replace(/\D/g, ''));
  return n > 0 ? n : undefined;
};
const MINIMOS = [1, 2, 3, 4, 5];

export function Busqueda({ filtros, ubicacion, tarjetas, total, pagina, paginas, tipos, amenities, claveMapa, descripcion }: Props) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [ubic, setUbic] = useState<UbicacionElegida | null>(ubicacion);
  const [resaltado, setResaltado] = useState<number | null>(null);
  const [vista, setVista] = useState<'lista' | 'mapa'>('lista');
  const ir = (f: FiltrosPortal) => iniciar(() => router.push(`/buscar${aQuery(f)}`, { scroll: false }));
  const { zona: _z, pagina: _p, ...sinZona } = filtros;
  const queryMapa = aQuery({ ...sinZona, orden: undefined });
  const extra = filtrosExtra(filtros);
  const op = filtros.operacion;
  const monedaPorDefecto = !op || op === 'venta' ? 'USD' : 'ARS';
  const { pagina: _pa, orden: _or, ...criterios } = filtros;
  const consultaAlerta = aQuery(criterios);

  // Demanda sin oferta: la búsqueda que no encontró nada se informa una vez por sesión (sin datos personales).
  useEffect(() => {
    if (total > 0 || !consultaAlerta) return;
    const clave = `sin-resultado:${consultaAlerta}`;
    try {
      if (sessionStorage.getItem(clave)) return;
      sessionStorage.setItem(clave, '1');
    } catch {
      // Sin sessionStorage (modo privado estricto): se informa igual; el servidor no la repite en el día.
    }
    void fetch('/api/v1/portal/sin-resultado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ consulta: consultaAlerta }) }).catch(() => {});
  }, [total, consultaAlerta]);

  function aplicar(form: HTMLFormElement) {
    const d = new FormData(form);
    const precioMin = num(d.get('min'));
    const precioMax = num(d.get('max'));
    ir({
      operacion: (String(d.get('op') ?? '') || undefined) as Operacion | undefined,
      ubicacion: ubic?.id,
      tipo: String(d.get('tipo') ?? '') || undefined,
      moneda: precioMin || precioMax ? ((String(d.get('moneda') ?? '') || monedaPorDefecto) as 'USD' | 'ARS') : undefined,
      precioMin,
      precioMax,
      ambientes: num(d.get('amb')),
      dormitorios: num(d.get('dorm')),
      banos: num(d.get('banos')),
      supMin: num(d.get('supmin')),
      supMax: num(d.get('supmax')),
      expensasMax: num(d.get('expmax')),
      amenities: d.getAll('amen').map(String),
      destacadas: d.get('dest') === '1' || undefined,
      zona: filtros.zona,
      orden: (String(d.get('orden') ?? '') || undefined) as Orden | undefined,
    });
  }

  return (
    <div className="busqueda">
      <form
        className="filtros"
        role="search"
        aria-label="Filtrar propiedades"
        // key: si cambia la URL (atrás/adelante), el formulario vuelve a leer los filtros.
        key={aQuery(filtros)}
        onSubmit={(e) => {
          e.preventDefault();
          aplicar(e.currentTarget);
        }}
      >
        <label className="sl">
          Operación
          <select name="op" defaultValue={op ?? ''}>
            <option value="">Todas</option>
            {OPERACIONES.map((o) => (
              <option key={o} value={o}>
                {NOMBRE_OPERACION[o]}
              </option>
            ))}
          </select>
        </label>
        <CampoUbicacion inicial={ubicacion} onCambio={setUbic} etiqueta="Dónde" />
        <label className="sl">
          Tipo
          <select name="tipo" defaultValue={filtros.tipo ?? ''}>
            <option value="">Todos</option>
            {tipos.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.nombre}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="rango">
          <legend>Precio</legend>
          <select name="moneda" aria-label="Moneda" defaultValue={filtros.moneda ?? monedaPorDefecto}>
            <option value="USD">USD</option>
            <option value="ARS">$</option>
          </select>
          <input name="min" inputMode="numeric" aria-label="Precio desde" placeholder="Desde" defaultValue={filtros.precioMin ?? ''} />
          <input name="max" inputMode="numeric" aria-label="Precio hasta" placeholder="Hasta" defaultValue={filtros.precioMax ?? ''} />
        </fieldset>
        <label className="sl">
          Ambientes
          <select name="amb" defaultValue={filtros.ambientes ?? ''}>
            <option value="">Todos</option>
            {MINIMOS.map((n) => (
              <option key={n} value={n}>
                {n === 1 ? '1 o más' : `${n} o más`}
              </option>
            ))}
          </select>
        </label>
        <label className="sl">
          Dormitorios
          <select name="dorm" defaultValue={filtros.dormitorios ?? ''}>
            <option value="">Todos</option>
            {MINIMOS.map((n) => (
              <option key={n} value={n}>
                {`${n} o más`}
              </option>
            ))}
          </select>
        </label>
        <details className="mas-filtros" open={extra > 0}>
          <summary className="btn">Más filtros{extra > 0 ? ` (${extra})` : ''}</summary>
          <div className="mas-filtros-panel">
            <label className="sl">
              Baños
              <select name="banos" defaultValue={filtros.banos ?? ''}>
                <option value="">Todos</option>
                {MINIMOS.slice(0, 4).map((n) => (
                  <option key={n} value={n}>{`${n} o más`}</option>
                ))}
              </select>
            </label>
            <fieldset className="rango">
              <legend>Superficie (m²)</legend>
              <input name="supmin" inputMode="numeric" aria-label="Superficie desde, en metros cuadrados" placeholder="Desde" defaultValue={filtros.supMin ?? ''} />
              <input name="supmax" inputMode="numeric" aria-label="Superficie hasta, en metros cuadrados" placeholder="Hasta" defaultValue={filtros.supMax ?? ''} />
            </fieldset>
            <label className="sl">
              Expensas hasta ($)
              <input name="expmax" inputMode="numeric" placeholder="Sin límite" defaultValue={filtros.expensasMax ?? ''} />
            </label>
            {amenities.length > 0 && (
              <fieldset className="amenities">
                <legend>Que tenga</legend>
                {amenities.map((a) => (
                  <label key={a.clave} className="check">
                    <input type="checkbox" name="amen" value={a.clave} defaultChecked={filtros.amenities?.includes(a.clave)} /> {a.nombre}
                  </label>
                ))}
              </fieldset>
            )}
            <label className="check">
              <input type="checkbox" name="dest" value="1" defaultChecked={filtros.destacadas} /> Solo destacadas
            </label>
          </div>
        </details>
        <div className="filtros-acciones">
          <button type="submit" className="btn p" disabled={pendiente}>
            {pendiente ? 'Buscando…' : 'Aplicar filtros'}
          </button>
          <Link href="/buscar" className="btn">
            Limpiar
          </Link>
        </div>
        <input type="hidden" name="orden" value={filtros.orden ?? ''} />
      </form>

      <div className="resultados-barra">
        <p role="status" aria-live="polite" className="resultados-total">
          {pendiente ? 'Buscando…' : total === 0 ? 'No encontramos propiedades con estos filtros' : `${total.toLocaleString('es-AR')} ${total === 1 ? 'propiedad' : 'propiedades'}`}
          {filtros.zona && (
            <button type="button" className="chip-quitar" onClick={() => ir({ ...filtros, zona: undefined, pagina: undefined })}>
              En la zona del mapa <span aria-hidden="true">✕</span>
              <span className="sr-only"> (quitar)</span>
            </button>
          )}
        </p>
        <div className="row">
          {total > 0 && <CrearAlerta consulta={consultaAlerta} descripcion={descripcion} />}
          <label className="sl en-linea">
            Ordenar por
            <select value={filtros.orden ?? 'recientes'} onChange={(e) => ir({ ...filtros, orden: e.target.value as Orden, pagina: undefined })}>
              {ORDENES.map((o) => (
                <option key={o} value={o}>
                  {NOMBRE_ORDEN[o]}
                </option>
              ))}
            </select>
          </label>
          {claveMapa && (
            <button type="button" className="btn sm solo-movil" aria-pressed={vista === 'mapa'} onClick={() => setVista(vista === 'lista' ? 'mapa' : 'lista')}>
              {vista === 'lista' ? 'Ver mapa' : 'Ver lista'}
            </button>
          )}
        </div>
      </div>

      <div className={`lista-mapa${claveMapa ? '' : ' sin-mapa'}`} data-vista={vista}>
        <div className="lista" aria-busy={pendiente}>
          {tarjetas.length === 0 ? (
            <div className="card vacio">
              <p>Probá con menos filtros o con otra zona. También podés dejar una alerta: te escribimos apenas se publique algo así.</p>
              <div className="row">
                <CrearAlerta consulta={consultaAlerta} descripcion={descripcion} destacado />
                <Link href="/buscar" className="btn">
                  Ver todas las propiedades
                </Link>
              </div>
            </div>
          ) : (
            <ul className="grilla-tarjetas" onMouseLeave={() => setResaltado(null)}>
              {tarjetas.map((t, i) => (
                <li key={t.id} className={resaltado === t.id ? 'resaltada' : undefined} onMouseEnter={() => setResaltado(t.id)} onFocus={() => setResaltado(t.id)}>
                  <Tarjeta t={t} prioridad={i < 2} />
                </li>
              ))}
            </ul>
          )}
          {paginas > 1 && (
            <nav className="paginas" aria-label="Páginas de resultados">
              {pagina > 1 && (
                <Link href={`/buscar${aQuery({ ...filtros, pagina: pagina - 1 })}`} className="btn" rel="prev">
                  Anterior
                </Link>
              )}
              <span>
                Página {pagina} de {paginas}
              </span>
              {pagina < paginas && (
                <Link href={`/buscar${aQuery({ ...filtros, pagina: pagina + 1 })}`} className="btn" rel="next">
                  Siguiente
                </Link>
              )}
            </nav>
          )}
        </div>
        {claveMapa && (
          <MapaPortal
            clave={claveMapa}
            query={queryMapa}
            zona={filtros.zona ?? null}
            resaltado={resaltado}
            onResaltar={setResaltado}
            onBuscarZona={(z: Zona) => ir({ ...filtros, zona: z, pagina: undefined })}
          />
        )}
      </div>
    </div>
  );
}
