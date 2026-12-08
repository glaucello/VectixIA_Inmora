'use client';

import Link from 'next/link';
import { useState } from 'react';
import { NOMBRE_ORIGEN_PERSONA, nombreCompleto, tiempoRelativo, type FilaPersona } from '@/dominio/crm';
import { FormularioPersona } from './FormularioPersona';

interface Props {
  filas: FilaPersona[];
  total: number;
  paginas: number;
  filtros: { q: string; resp: string; pagina: number };
  equipo: { id: number; nombre: string }[];
  puedeCrear: boolean;
  puedeAsignar: boolean;
  verEquipo: boolean;
}

/** Personas: búsqueda por nombre, correo o teléfono, filtro por responsable y alta a mano. */
export function ListaPersonas({ filas, total, paginas, filtros, equipo, puedeCrear, puedeAsignar, verEquipo }: Props) {
  const [nueva, setNueva] = useState(false);
  const ahora = new Date();
  const hayFiltros = Boolean(filtros.q || filtros.resp);
  const conPagina = (n: number) => {
    const q = new URLSearchParams(Object.entries({ q: filtros.q, resp: filtros.resp, pagina: n > 1 ? String(n) : '' }).filter(([, v]) => v));
    return `/personas${q.size ? `?${q}` : ''}`;
  };

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Personas</h1>
          <p className="note">
            {total.toLocaleString('es-AR')} {total === 1 ? 'persona' : 'personas'}
            {hayFiltros ? ' con estos filtros' : ''}. Interesados, propietarios y colegas con su historial.
          </p>
        </div>
        {puedeCrear && (
          <button type="button" className="btn p" onClick={() => setNueva(true)}>
            + Nueva persona
          </button>
        )}
      </div>

      <form method="get" action="/personas" className="card row" role="search" aria-label="Filtrar personas" style={{ alignItems: 'flex-end' }}>
        <label className="srch" style={{ flex: '1 1 280px' }}>
          <span className="sr-only">Buscar</span>
          <input type="search" name="q" defaultValue={filtros.q} placeholder="Nombre, correo o teléfono" />
        </label>
        {verEquipo && equipo.length > 1 && (
          <label className="sl">
            Responsable
            <select name="resp" defaultValue={filtros.resp}>
              <option value="">Todos</option>
              {equipo.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" className="btn dk">
          Buscar
        </button>
        {hayFiltros && (
          <Link href="/personas" className="btn">
            Limpiar
          </Link>
        )}
      </form>

      <section className="card" aria-label="Listado de personas">
        {filas.length === 0 ? (
          <div className="vacio">
            <p>{hayFiltros ? 'No hay nadie con esos datos.' : 'Todavía no hay personas. Llegan con las consultas del portal y de WhatsApp, o se cargan a mano.'}</p>
          </div>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  <th scope="col">Contacto</th>
                  <th scope="col">Oportunidades</th>
                  {verEquipo && <th scope="col">Responsable</th>}
                  <th scope="col">Última actividad</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/personas/${p.id}`} className="persona">
                        <b>{nombreCompleto(p)}</b>
                      </Link>
                      <div className="note">{NOMBRE_ORIGEN_PERSONA[p.origen]}</div>
                    </td>
                    <td>
                      {p.telefono && <div>{p.telefono}</div>}
                      {p.email && <div className="note" style={{ overflowWrap: 'anywhere' }}>{p.email}</div>}
                    </td>
                    <td>{p.oportunidadesAbiertas > 0 ? `${p.oportunidadesAbiertas} abierta${p.oportunidadesAbiertas === 1 ? '' : 's'}` : <span className="note">Ninguna abierta</span>}</td>
                    {verEquipo && <td>{p.responsable ?? <span className="note">Sin responsable</span>}</td>}
                    <td className="note">{tiempoRelativo(p.ultimaActividad, ahora)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {paginas > 1 && (
          <nav className="paginas" aria-label="Páginas">
            {filtros.pagina > 1 && (
              <Link href={conPagina(filtros.pagina - 1)} className="btn sm">
                Anterior
              </Link>
            )}
            <span className="note">
              Página {filtros.pagina} de {paginas}
            </span>
            {filtros.pagina < paginas && (
              <Link href={conPagina(filtros.pagina + 1)} className="btn sm">
                Siguiente
              </Link>
            )}
          </nav>
        )}
      </section>
      {puedeCrear && <FormularioPersona abierto={nueva} onCerrar={() => setNueva(false)} equipo={equipo} puedeAsignar={puedeAsignar} />}
    </>
  );
}
