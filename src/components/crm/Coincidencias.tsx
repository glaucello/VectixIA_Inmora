'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { NOMBRE_CRITERIO, textoPuntaje, type CoincidenciaPropiedad, type Criterio } from '@/dominio/matching';
import { urlFicha } from '@/dominio/portal-busqueda';
import { mensajeError, patch } from '@/lib/api';
import { IconoAviso, IconoCruz, IconoTilde } from '../Iconos';
import { AvisoError } from '../ui/Formulario';

const VISIBLES = 5;
const LEER: Record<Criterio['resultado'], string> = { cumple: 'Cumple', parcial: 'En parte', no: 'No cumple' };

/** Criterio por criterio: tilde, aviso o cruz (no depende solo del color). */
export function DetalleCriterios({ detalle }: { detalle: Criterio[] }) {
  return (
    <ul className="criterios">
      {detalle
        .filter((c) => c.clave !== 'operacion')
        .map((c) => {
          const Icono = c.resultado === 'cumple' ? IconoTilde : c.resultado === 'parcial' ? IconoAviso : IconoCruz;
          return (
            <li key={c.clave} className={c.resultado}>
              <Icono aria-hidden="true" />
              <span className="sr-only">{LEER[c.resultado]}: </span>
              <b>{NOMBRE_CRITERIO[c.clave]}:</b> {c.texto}
            </li>
          );
        })}
    </ul>
  );
}

export function ChipPuntaje({ puntaje }: { puntaje: number }) {
  return <EstadoChip tipo={puntaje >= 85 ? 'positivo' : 'en-curso'}>{`${textoPuntaje(puntaje)} de coincidencia`}</EstadoChip>;
}

/**
 * Matching en la ficha del interesado: las propiedades publicadas que coinciden con lo que busca, de
 * mayor a menor puntaje, con el porqué. Se pueden descartar (no se muestran ni se avisan más).
 */
export function CoincidenciasOportunidad({
  oportunidadId,
  coincidencias,
  conBusqueda,
  puedeEditar,
}: {
  oportunidadId: number;
  coincidencias: CoincidenciaPropiedad[];
  conBusqueda: boolean;
  puedeEditar: boolean;
}) {
  const router = useRouter();
  const [todas, setTodas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<number | null>(null);
  const activas = coincidencias.filter((c) => c.estado !== 'descartada');
  const descartadas = coincidencias.filter((c) => c.estado === 'descartada');
  const mostradas = todas ? activas : activas.slice(0, VISIBLES);

  async function cambiar(propiedadId: number, descartada: boolean) {
    setError(null);
    setOcupada(propiedadId);
    try {
      await patch(`/api/v1/oportunidades/${oportunidadId}/coincidencias/${propiedadId}`, { descartada });
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupada(null);
    }
  }

  return (
    <section className="coincidencias" aria-labelledby={`coin-${oportunidadId}`}>
      <h4 id={`coin-${oportunidadId}`}>Coincidencias{activas.length ? ` (${activas.length})` : ''}</h4>
      {error && <AvisoError>{error}</AvisoError>}
      {!conBusqueda && <p className="note">Cargá qué busca para ver las propiedades publicadas que coinciden.</p>}
      {conBusqueda && activas.length === 0 && <p className="note">Ninguna propiedad publicada coincide todavía. Cuando entre una, le avisamos a su responsable.</p>}
      {mostradas.length > 0 && (
        <ul className="lista-coincidencias">
          {mostradas.map((c) => (
            <li key={c.propiedadId}>
              <div className="cab">
                <a className="ln2" href={urlFicha(c.codigo, c.titulo)} target="_blank" rel="noopener noreferrer">
                  {c.codigo} · {c.titulo}
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
                <ChipPuntaje puntaje={c.puntaje} />
              </div>
              <div className="note">
                {c.ubicacion} · {c.precio}
                {c.yaEnviada && ' · ya se la mandaste'}
              </div>
              <DetalleCriterios detalle={c.detalle} />
              {puedeEditar && (
                <button type="button" className="linkbtn" disabled={ocupada === c.propiedadId} onClick={() => void cambiar(c.propiedadId, true)}>
                  Descartar
                  <span className="sr-only"> {c.codigo}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {activas.length > VISIBLES && (
        <button type="button" className="linkbtn" onClick={() => setTodas((v) => !v)} aria-expanded={todas}>
          {todas ? 'Ver menos' : `Ver las ${activas.length}`}
        </button>
      )}
      {descartadas.length > 0 && (
        <details className="historial">
          <summary>Descartadas ({descartadas.length})</summary>
          <ul className="lista-simple">
            {descartadas.map((c) => (
              <li key={c.propiedadId}>
                {c.codigo} · {c.titulo} <span className="note">({textoPuntaje(c.puntaje)})</span>{' '}
                {puedeEditar && (
                  <button type="button" className="linkbtn" disabled={ocupada === c.propiedadId} onClick={() => void cambiar(c.propiedadId, false)}>
                    Volver a mostrar
                    <span className="sr-only"> {c.codigo}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
