'use client';

import { useState } from 'react';
import { NOMBRE_METRICA, variacion, type Dia, type Metrica, type Totales } from '@/dominio/estadisticas';

const MOSTRAR: Metrica[] = ['vistas', 'consultas', 'clicsWhatsapp', 'favoritos', 'descargasPdf', 'visitasRealizadas'];
const fechaCorta = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const numero = (n: number) => n.toLocaleString('es-AR');

function Cambio({ actual, anterior }: { actual: number; anterior: number }) {
  const v = variacion(actual, anterior);
  if (v === null) return actual > 0 ? <span className="rend-cambio">sin datos del mes anterior</span> : null;
  if (v === 0) return <span className="rend-cambio">igual que el mes anterior</span>;
  return (
    <span className={`rend-cambio ${v > 0 ? 'sube' : 'baja'}`}>
      <span aria-hidden="true">{v > 0 ? '▲' : '▼'}</span> {Math.abs(v)} % {v > 0 ? 'más' : 'menos'} que el mes anterior
    </span>
  );
}

/** Barras de vistas por día, con el detalle del día al pasar el mouse o con el teclado. */
function Grafico({ dias }: { dias: Dia[] }) {
  const [activo, setActivo] = useState<number | null>(null);
  const max = Math.max(1, ...dias.map((d) => d.vistas));
  const ancho = 100 / dias.length;
  const d = activo === null ? null : dias[activo]!;
  return (
    <div className="rend-grafico">
      <div className="rend-tip" aria-live="polite">
        {d ? (
          <>
            <b>{fechaCorta(d.fecha)}</b>: {numero(d.vistas)} {d.vistas === 1 ? 'vista' : 'vistas'} · {numero(d.consultas)} {d.consultas === 1 ? 'consulta' : 'consultas'}
          </>
        ) : (
          <span className="note">Vistas por día (máximo {numero(max)}); el punto marca los días con consultas. Pasá el mouse por una barra para ver el día.</span>
        )}
      </div>
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" role="img" aria-label={`Vistas por día del ${fechaCorta(dias[0]!.fecha)} al ${fechaCorta(dias.at(-1)!.fecha)}; máximo ${max} en un día.`} onMouseLeave={() => setActivo(null)}>
        <line x1="0" x2="100" y1="59.5" y2="59.5" className="rend-base" vectorEffect="non-scaling-stroke" />
        {dias.map((x, i) => {
          const h = x.vistas === 0 ? 0 : Math.max(1.5, (x.vistas / max) * 56);
          return (
            <g key={x.fecha} onMouseEnter={() => setActivo(i)}>
              {/* Zona sensible de toda la columna: más fácil de apuntar que la barra. */}
              <rect x={i * ancho} y="0" width={ancho} height="60" fill="transparent" />
              {h > 0 && <rect x={i * ancho + ancho * 0.15} y={59 - h} width={ancho * 0.7} height={h} rx="0.6" className={activo === i ? 'rend-barra activa' : 'rend-barra'} />}
              {x.consultas > 0 && <circle cx={i * ancho + ancho / 2} cy={59 - h - 2.5} r="1.1" className="rend-punto" />}
            </g>
          );
        })}
      </svg>
      <div className="rend-eje" aria-hidden="true">
        <span>{fechaCorta(dias[0]!.fecha)}</span>
        <span>Hoy</span>
      </div>
      <input
        type="range"
        className="rend-cursor"
        min={0}
        max={dias.length - 1}
        value={activo ?? dias.length - 1}
        onChange={(e) => setActivo(Number(e.target.value))}
        onFocus={() => setActivo(dias.length - 1)}
        onBlur={() => setActivo(null)}
        aria-label="Elegir un día del gráfico"
        aria-valuetext={d ? `${fechaCorta(d.fecha)}: ${d.vistas} vistas, ${d.consultas} consultas` : undefined}
      />
    </div>
  );
}

/**
 * "En el sitio": lo que pasó con la propiedad en el portal los últimos 30 días, contra los 30
 * anteriores. Sin datos de quién la miró.
 */
export function RendimientoPropiedad({ dias, actual, anterior, tasa, publicada }: { dias: Dia[]; actual: Totales; anterior: Totales; tasa: number | null; publicada: boolean }) {
  const vacio = MOSTRAR.every((m) => actual[m] === 0);
  return (
    <section className="card rendimiento" aria-labelledby="h-rendimiento">
      <h2 id="h-rendimiento">En el sitio, últimos 30 días</h2>
      {vacio ? (
        <p className="note">{publicada ? 'Todavía nadie la miró en el sitio en estos 30 días.' : 'Cuando esté publicada vas a ver acá cuántos la miran y consultan.'}</p>
      ) : (
        <>
          <dl className="rend-cifras">
            {MOSTRAR.map((m) => (
              <div key={m}>
                <dt>{NOMBRE_METRICA[m]}</dt>
                <dd>
                  <b>{numero(actual[m])}</b>
                  <Cambio actual={actual[m]} anterior={anterior[m]} />
                </dd>
              </div>
            ))}
          </dl>
          {tasa !== null && (
            <p className="rend-tasa">
              <b>{tasa.toLocaleString('es-AR')}</b> consultas cada 100 vistas.
            </p>
          )}
          <Grafico dias={dias} />
          <details className="rend-tabla">
            <summary>Ver día por día</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Día</th>
                  <th scope="col" className="num">Vistas</th>
                  <th scope="col" className="num">Consultas</th>
                  <th scope="col" className="num">WhatsApp</th>
                </tr>
              </thead>
              <tbody>
                {[...dias].reverse().filter((x) => x.vistas || x.consultas || x.clicsWhatsapp).map((x) => (
                  <tr key={x.fecha}>
                    <td>{fechaCorta(x.fecha)}</td>
                    <td className="num">{numero(x.vistas)}</td>
                    <td className="num">{numero(x.consultas)}</td>
                    <td className="num">{numero(x.clicsWhatsapp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
      <p className="note">Se actualiza cada 10 minutos. No cuenta robots ni las visitas del equipo con sesión abierta; cada persona cuenta una vez por día.</p>
    </section>
  );
}
