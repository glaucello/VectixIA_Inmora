import Link from 'next/link';
import { ChipPuntaje, DetalleCriterios } from '@/components/crm/Coincidencias';
import type { Interesado } from '@/dominio/matching';

/**
 * Matching en la ficha de la propiedad: los interesados con oportunidad abierta cuya búsqueda
 * coincide con ella (solo los que quien mira puede ver), de mayor a menor puntaje.
 */
export function InteresadosPropiedad({ interesados, publicada }: { interesados: Interesado[]; publicada: boolean }) {
  const activos = interesados.filter((i) => i.estado !== 'descartada');
  const descartados = interesados.length - activos.length;
  return (
    <section className="card stk" aria-labelledby="h-interesados" id="interesados">
      <h2 id="h-interesados">Interesados que coinciden{activos.length ? ` (${activos.length})` : ''}</h2>
      {!publicada && <p className="note">Se calculan cuando la propiedad está publicada.</p>}
      {publicada && activos.length === 0 && <p className="note">Ninguna búsqueda abierta coincide con esta propiedad.</p>}
      {activos.length > 0 && (
        <ul className="lista-coincidencias">
          {activos.map((i) => (
            <li key={i.oportunidadId}>
              <div className="cab">
                <Link className="ln2" href={`/personas/${i.personaId}#op-${i.oportunidadId}`}>
                  {i.persona}
                </Link>
                <ChipPuntaje puntaje={i.puntaje} />
              </div>
              <div className="note">
                {i.responsable ? `Lo atiende ${i.responsable}` : 'Sin responsable'}
                {i.estado === 'enviada' && ' · ya se la mandaron'}
              </div>
              <details className="porque">
                <summary>Por qué coincide</summary>
                <DetalleCriterios detalle={i.detalle} />
              </details>
            </li>
          ))}
        </ul>
      )}
      {descartados > 0 && <p className="note">{descartados === 1 ? '1 interesado la descartó.' : `${descartados} interesados la descartaron.`}</p>}
    </section>
  );
}
