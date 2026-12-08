'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  diaCorto,
  diasDeSemana,
  faltaDevolucion,
  fechaAr,
  fechaLegible,
  HORA_MAX_AGENDA,
  HORA_MIN_AGENDA,
  horaAr,
  minutosDelDiaAr,
  sumarDias,
  type DatosAgenda,
  type Visita,
} from '@/dominio/agenda';
import { ChipVisita } from './ChipVisita';
import { DetalleVisita, DialogoVisita } from './DialogosVisita';

const ALTO_HORA = 64; // px por hora en la grilla (igual que las líneas del CSS de .ag-cuerpo)
const HORAS = Array.from({ length: HORA_MAX_AGENDA - HORA_MIN_AGENDA }, (_, i) => HORA_MIN_AGENDA + i);

/** Columnas lado a lado para las visitas que se pisan en un mismo día (de distintas personas del equipo). */
function carriles(lista: Visita[]): Map<number, { carril: number; de: number }> {
  const r = new Map<number, { carril: number; de: number }>();
  const orden = [...lista].sort((a, b) => a.inicio.localeCompare(b.inicio));
  let grupo: Visita[] = [];
  let finGrupo = '';
  const cerrar = () => {
    const fines: string[] = [];
    const asignado = grupo.map((v) => {
      let c = fines.findIndex((f) => f <= v.inicio);
      if (c === -1) c = fines.push(v.fin) - 1;
      else fines[c] = v.fin;
      return [v.id, c] as const;
    });
    for (const [id, c] of asignado) r.set(id, { carril: c, de: fines.length });
    grupo = [];
  };
  for (const v of orden) {
    if (grupo.length && v.inicio >= finGrupo) {
      cerrar();
      finGrupo = '';
    }
    grupo.push(v);
    if (v.fin > finGrupo) finGrupo = v.fin;
  }
  if (grupo.length) cerrar();
  return r;
}

const claseEstado = (v: Visita, ahora: Date) => (faltaDevolucion(v, ahora) ? 'falta' : v.estado);

export function Agenda({ d, usuarioId, ahoraIso }: { d: DatosAgenda; usuarioId: number; ahoraIso: string }) {
  const router = useRouter();
  const ahora = new Date(ahoraIso);
  const hoy = fechaAr(ahora);
  const dias = diasDeSemana(d.desde);
  const [detalle, setDetalle] = useState<Visita | null>(null);
  const [nueva, setNueva] = useState<{ fecha?: string } | null>(null);
  const [reprogramar, setReprogramar] = useState<Visita | null>(null);
  const qs = (desde: string, agente = d.agenteId) => `/agenda?desde=${desde}${agente ? `&agente=${agente}` : ''}`;
  const porDia = new Map(dias.map((f) => [f, d.visitas.filter((v) => fechaAr(new Date(v.inicio)) === f)]));
  const pendientes = d.visitas.filter((v) => faltaDevolucion(v, ahora)).length;
  const titulo = `${fechaLegible(d.desde, hoy)} al ${fechaLegible(d.hasta, hoy)}`;

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Agenda</h1>
          <p className="note">
            Semana del {titulo}
            {pendientes > 0 && ` · ${pendientes} ${pendientes === 1 ? 'visita espera' : 'visitas esperan'} la devolución`}
          </p>
        </div>
        <div className="acciones">
          <nav className="seg" aria-label="Semana">
            <Link href={qs(sumarDias(d.desde, -7))} aria-label="Semana anterior">
              ‹
            </Link>
            <Link href={qs(hoy)} aria-current={dias.includes(hoy) ? 'true' : undefined}>
              Hoy
            </Link>
            <Link href={qs(sumarDias(d.desde, 7))} aria-label="Semana siguiente">
              ›
            </Link>
          </nav>
          {d.puede.verTodos && (
            <label className="sl">
              <span>De</span>
              <select value={d.agenteId ?? ''} onChange={(e) => router.push(qs(d.desde, e.target.value ? Number(e.target.value) : null))}>
                <option value="">Todo el equipo</option>
                {d.equipo.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="btn p" onClick={() => setNueva({})}>
            + Visita
          </button>
        </div>
      </div>

      {/* Escritorio: semana en grilla de horas. */}
      <div className="agenda-semana" role="region" aria-label={`Semana del ${titulo}`}>
        <div className="ag-cab" aria-hidden="true">
          <span />
          {dias.map((f) => (
            <span key={f} className={f === hoy ? 'hoy' : undefined}>
              {diaCorto(f)}
            </span>
          ))}
        </div>
        <div className="ag-cuerpo" style={{ height: HORAS.length * ALTO_HORA }}>
          <div className="ag-horas" aria-hidden="true">
            {HORAS.map((h) => (
              <span key={h} style={{ top: (h - HORA_MIN_AGENDA) * ALTO_HORA }}>
                {String(h).padStart(2, '0')}:00
              </span>
            ))}
          </div>
          {dias.map((f) => {
            const lista = porDia.get(f) ?? [];
            const c = carriles(lista);
            return (
              <div key={f} className={`ag-dia${f === hoy ? ' hoy' : ''}`}>
                <h2 className="sr-only">
                  {diaCorto(f)}: {lista.length ? `${lista.length} ${lista.length === 1 ? 'visita' : 'visitas'}` : 'sin visitas'}
                </h2>
                <button type="button" className="ag-hueco" aria-label={`Agendar el ${diaCorto(f)}`} onClick={() => setNueva({ fecha: f })} tabIndex={-1} />
                {lista.map((v) => {
                  const ini = new Date(v.inicio);
                  const desde = Math.max(minutosDelDiaAr(ini), HORA_MIN_AGENDA * 60);
                  const hasta = Math.min(minutosDelDiaAr(new Date(v.fin)) || 24 * 60, HORA_MAX_AGENDA * 60);
                  const { carril, de } = c.get(v.id) ?? { carril: 0, de: 1 };
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={`ag-visita ${claseEstado(v, ahora)}${v.agente.id !== usuarioId ? ' ajena' : ''}`}
                      style={{
                        top: ((desde - HORA_MIN_AGENDA * 60) / 60) * ALTO_HORA,
                        height: Math.max(22, ((hasta - desde) / 60) * ALTO_HORA - 2),
                        left: `calc(${(carril / de) * 100}% + 2px)`,
                        width: `calc(${100 / de}% - 4px)`,
                      }}
                      onClick={() => setDetalle(v)}
                    >
                      <b>
                        {horaAr(ini)} {v.propiedad.codigo}
                      </b>
                      <span>
                        {v.persona.nombre}
                        {d.puede.verTodos && !d.agenteId && v.agente.id !== usuarioId && <span className="quien"> · {v.agente.nombre.split(' ')[0]}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Celular: lista por día. */}
      <ol className="agenda-lista" aria-label={`Semana del ${titulo}`}>
        {dias.map((f) => {
          const lista = porDia.get(f) ?? [];
          return (
            <li key={f} className={f === hoy ? 'hoy' : undefined}>
              <h2>
                {diaCorto(f)}
                {f === hoy && <span className="note"> · hoy</span>}
              </h2>
              {lista.length === 0 ? (
                <p className="note">Sin visitas.</p>
              ) : (
                <ul>
                  {lista.map((v) => (
                    <li key={v.id}>
                      <button type="button" className={`ag-item ${claseEstado(v, ahora)}`} onClick={() => setDetalle(v)}>
                        <span className="h">
                          {horaAr(new Date(v.inicio))}
                          <span className="note">{horaAr(new Date(v.fin))}</span>
                        </span>
                        <span>
                          <b>{v.propiedad.codigo}</b> · {v.persona.nombre}
                          <span className="note">{[v.propiedad.zona, d.puede.verTodos && !d.agenteId ? v.agente.nombre : null].filter(Boolean).join(' · ')}</span>
                          <ChipVisita v={v} ahora={ahora} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      <ul className="ag-leyenda" aria-label="Referencias">
        <li className="solicitada">Sin confirmar</li>
        <li className="confirmada">Confirmada</li>
        <li className="falta">Falta la devolución</li>
        <li className="realizada">Realizada</li>
        <li className="cancelada">Cancelada o no vino</li>
      </ul>

      {detalle && (
        <DetalleVisita
          visita={detalle}
          motivos={d.motivos}
          ahora={ahora}
          onCerrar={() => setDetalle(null)}
          onReprogramar={() => {
            setReprogramar(detalle);
            setDetalle(null);
          }}
        />
      )}
      {nueva && (
        <DialogoVisita abierto onCerrar={() => setNueva(null)} equipo={d.equipo} usuarioId={usuarioId} paraOtros={d.puede.paraOtros} duracionMin={d.duracionMin} fechaInicial={nueva.fecha && nueva.fecha >= hoy ? nueva.fecha : undefined} />
      )}
      {reprogramar && <DialogoVisita abierto onCerrar={() => setReprogramar(null)} visita={reprogramar} equipo={d.equipo} usuarioId={usuarioId} paraOtros={d.puede.paraOtros} duracionMin={d.duracionMin} />}
    </>
  );
}
