'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { fechaHora } from '@/components/crm/comun';
import type { Moneda } from '@/dominio/propiedades';
import {
  AJUSTE_MAXIMO,
  calcularAcm,
  MAX_COMPARABLES,
  MINIMO_COMPARABLES,
  NOMBRE_OPERACION_TASACION,
  plata,
  type Candidato,
  type Comparable,
  type DetalleTasacion as Detalle,
} from '@/dominio/tasaciones';
import { borrar, mensajeError, patch, post } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';
import { ChipTasacion } from './ChipTasacion';
import { aNumero, aTexto, DialogoReprogramarTasacion, leerNumeros } from './DialogosTasacion';

const m2 = (n: number | null) => (n === null ? '—' : n.toLocaleString('es-AR', { maximumFractionDigits: 1 }));
const porM2 = (n: number | null, moneda: Moneda) => (n === null ? '—' : plata(Math.round(n), moneda));
const kb = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`);

/** Pantalla de la tasación: comparables, cálculo por m² en vivo, valores y el informe en PDF. */
export function DetalleTasacion({
  t,
  candidatos,
  tasadores,
  duracionMin,
  usuarioId,
}: {
  t: Detalle;
  candidatos: Candidato[];
  tasadores: { id: number; nombre: string }[];
  duracionMin: number;
  usuarioId: number;
}) {
  const router = useRouter();
  const editar = t.puede.editar;
  const [error, setError] = useState<string | null>(null);
  const [reprogramar, setReprogramar] = useState(false);
  const [cancelar, setCancelar] = useState(false);
  const [externo, setExterno] = useState(false);

  // Lo que cambia el cálculo se edita acá y el ACM se recalcula en vivo (antes de guardar).
  const [moneda, setMoneda] = useState<Moneda>(t.moneda);
  const [supRef, setSupRef] = useState(aTexto(t.supReferencia));
  const [dolar, setDolar] = useState(aTexto(t.tipoCambio));
  const [ajustes, setAjustes] = useState<Record<number, string>>(() => Object.fromEntries(t.comparables.map((c) => [c.id, aTexto(c.ajustePct)])));

  const otraMoneda = t.comparables.some((c) => c.moneda !== moneda);
  const supNum = aNumero(supRef);
  const dolarNum = aNumero(dolar);
  const dolarEfectivo = dolarNum && dolarNum > 0 ? dolarNum : (t.tipoCambio ?? t.mepHoy);
  const acm = useMemo(
    () =>
      calcularAcm(
        t.comparables.map((c) => {
          const a = aNumero(ajustes[c.id] ?? '');
          return { ...c, ajustePct: a === null || Number.isNaN(a) ? null : a };
        }),
        { moneda, tipoCambio: dolarEfectivo, supReferencia: supNum && supNum > 0 ? supNum : null, operacion: t.operacion },
      ),
    [t.comparables, ajustes, moneda, dolarEfectivo, supNum, t.operacion],
  );
  const filaDe = new Map(acm.filas.map((f) => [f.id, f]));

  async function guardarAjuste(c: Comparable) {
    const texto = ajustes[c.id] ?? '';
    const n = aNumero(texto);
    if (n !== null && (Number.isNaN(n) || Math.abs(n) > AJUSTE_MAXIMO)) {
      setError(`El ajuste de “${c.descripcion}” tiene que ser un número entre -${AJUSTE_MAXIMO} y ${AJUSTE_MAXIMO}.`);
      return;
    }
    if (n === c.ajustePct || (n === 0 && c.ajustePct === null)) return;
    setError(null);
    try {
      await patch(`/api/v1/tasaciones/${t.id}/comparables/${c.id}`, { ajustePct: n });
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function quitar(c: Comparable) {
    setError(null);
    try {
      await borrar(`/api/v1/tasaciones/${t.id}/comparables/${c.id}`);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function agregar(c: Candidato) {
    setError(null);
    try {
      await post(`/api/v1/tasaciones/${t.id}/comparables`, { origen: 'cartera', propiedadId: c.propiedadId });
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  const reprogramable = t.estado === 'solicitada' || t.estado === 'agendada';
  const cancelable = t.estado !== 'cancelada' && t.estado !== 'informada';
  const sinAgregar = candidatos.filter((c) => !c.yaAgregado);
  const lleno = t.comparables.length >= MAX_COMPARABLES;

  return (
    <>
      <div className="bar">
        <div>
          <p className="crumb">
            <Link href="/tasaciones">Tasaciones</Link> › {t.propiedad.codigo}
          </p>
          <div className="ficha-cab">
            <h1 className="pt">{t.direccion || t.propiedad.codigo}</h1>
            <ChipTasacion t={t} />
          </div>
          <p className="note">
            <Link className="ln2" href={`/propiedades/${t.propiedad.id}`}>
              {t.propiedad.codigo}
            </Link>{' '}
            · {t.propiedadDatos.tipo} en {t.zona} · {NOMBRE_OPERACION_TASACION[t.operacion]}
            {t.propietario && (
              <>
                {' '}
                · Propietario:{' '}
                <Link className="ln2" href={`/personas/${t.propietario.id}`}>
                  {t.propietario.nombre}
                </Link>
              </>
            )}
          </p>
        </div>
        {(reprogramable || cancelable) && (
          <div className="acciones">
            {reprogramable && (
              <button type="button" className="btn" onClick={() => setReprogramar(true)}>
                {t.fechaVisita ? 'Reprogramar' : 'Agendar la visita'}
              </button>
            )}
            {cancelable && (
              <button type="button" className="btn" onClick={() => setCancelar(true)}>
                Cancelar tasación
              </button>
            )}
          </div>
        )}
      </div>

      {t.estado === 'cancelada' && (
        <div className="aviso" role="status">
          <span>Esta tasación está cancelada. Queda como registro; para volver a tasar, agendá una nueva desde la oportunidad.</span>
        </div>
      )}
      {error && <AvisoError>{error}</AvisoError>}

      <div className="ficha360 tas-cols">
        <div className="col-principal">
          {/* 1. Comparables */}
          <section className="card" aria-labelledby="t-comp">
            <div className="titulo-seccion">
              <h2 id="t-comp">Comparables ({t.comparables.length})</h2>
              {editar && !lleno && (
                <button type="button" className="btn sm" onClick={() => setExterno(true)}>
                  + Comparable externo
                </button>
              )}
            </div>
            <p className="note">
              Precio por m² cubierto, llevado a {moneda === 'USD' ? 'dólares' : 'pesos'}. El ajuste corrige cada uno por sus diferencias con esta propiedad (ubicación, estado, piso, si es precio de cierre…), entre -{AJUSTE_MAXIMO}% y +{AJUSTE_MAXIMO}%.
            </p>
            {t.comparables.length === 0 ? (
              <p className="vacio-lista">
                Todavía no hay comparables. {editar ? `Sumá al menos ${MINIMO_COMPARABLES}: de la cartera (abajo) o externos (portales, colegas).` : ''}
              </p>
            ) : (
              <div className="tw">
                <table className="tabla-comp">
                  <thead>
                    <tr>
                      <th scope="col">Comparable</th>
                      <th scope="col" className="num">
                        m²
                      </th>
                      <th scope="col" className="num">
                        Precio
                      </th>
                      <th scope="col" className="num">
                        Ajuste %
                      </th>
                      <th scope="col" className="num">
                        m² ajustado
                      </th>
                      {editar && (
                        <th scope="col">
                          <span className="sr-only">Acciones</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {t.comparables.map((c) => {
                      const f = filaDe.get(c.id);
                      return (
                        <tr key={c.id} className={f?.excluido ? 'excluido' : undefined}>
                          <td>
                            <b>{c.descripcion}</b>
                            <div className="note">
                              {c.codigo ? (
                                <Link className="ln2" href={`/propiedades/${c.propiedadId}`}>
                                  {c.codigo}
                                </Link>
                              ) : (
                                (c.fuente ?? 'Externo')
                              )}
                              {c.direccion ? ` · ${c.direccion}` : ''}
                              {c.esCierre ? ' · precio de cierre' : ' · precio de oferta'}
                            </div>
                            {f?.excluido && <div className="aviso-fila">No entra en el cálculo: {f.excluido.toLowerCase()}.</div>}
                          </td>
                          <td className="num" data-etiqueta="m²">{m2(c.supCubierta)}</td>
                          <td className="num" data-etiqueta="Precio">
                            {plata(c.precio, c.moneda)}
                            <div className="note">{f?.porM2 != null ? `${porM2(f.porM2, moneda)}/m²` : ''}</div>
                          </td>
                          <td className="num" data-etiqueta="Ajuste %">
                            {editar ? (
                              <input
                                className="in-ajuste"
                                aria-label={`Ajuste de ${c.descripcion}, en porcentaje`}
                                inputMode="decimal"
                                value={ajustes[c.id] ?? ''}
                                placeholder="0"
                                onChange={(e) => setAjustes((a) => ({ ...a, [c.id]: e.target.value }))}
                                onBlur={() => void guardarAjuste(c)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                }}
                              />
                            ) : c.ajustePct ? (
                              `${c.ajustePct > 0 ? '+' : ''}${aTexto(c.ajustePct)}%`
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="num" data-etiqueta="m² ajustado">
                            <b>{porM2(f?.ajustado ?? null, moneda)}</b>
                          </td>
                          {editar && (
                            <td>
                              <button type="button" className="linkbtn" onClick={() => void quitar(c)} aria-label={`Quitar ${c.descripcion}`}>
                                Quitar
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {editar && (
              <details className="sugeridos" open={t.comparables.length < MINIMO_COMPARABLES && sinAgregar.length > 0}>
                <summary>Sugeridos de la cartera ({sinAgregar.length})</summary>
                {sinAgregar.length === 0 ? (
                  <p className="vacio-lista">No hay propiedades de la cartera del mismo tipo y operación en la zona o alrededores con precio y superficie cargados.</p>
                ) : (
                  <ul className="lista-simple">
                    {sinAgregar.map((c) => (
                      <li key={c.propiedadId} className="cand">
                        <span>
                          <b>{c.codigo}</b> · {c.titulo}
                          <span className="note">
                            {' '}
                            {c.zona} · {m2(c.supCubierta)} m² · {plata(c.precio, c.moneda)}
                            {c.esCierre ? ' · cerrada' : ''}
                          </span>
                        </span>
                        <button type="button" className="btn sm" disabled={lleno} onClick={() => void agregar(c)}>
                          Agregar
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            )}
          </section>

          {/* 2. Cálculo */}
          <section className="card" aria-labelledby="t-acm">
            <h2 id="t-acm">Cálculo por m²</h2>
            {acm.avisos.length > 0 && (
              <ul className="avisos-acm">
                {acm.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
            {acm.porM2 ? (
              <>
                <dl className="acm-stats">
                  <div>
                    <dt>Mínimo</dt>
                    <dd>{porM2(acm.porM2.minimo, moneda)}</dd>
                  </div>
                  <div>
                    <dt>1.er cuartil</dt>
                    <dd>{porM2(acm.porM2.p25, moneda)}</dd>
                  </div>
                  <div className="central">
                    <dt>Mediana</dt>
                    <dd>{porM2(acm.porM2.mediana, moneda)}</dd>
                  </div>
                  <div>
                    <dt>3.er cuartil</dt>
                    <dd>{porM2(acm.porM2.p75, moneda)}</dd>
                  </div>
                  <div>
                    <dt>Máximo</dt>
                    <dd>{porM2(acm.porM2.maximo, moneda)}</dd>
                  </div>
                </dl>
                <p className="note">
                  Con {acm.usados} {acm.usados === 1 ? 'comparable' : 'comparables'}, por m² ajustado.
                  {acm.propuesta && supNum ? ` Aplicado a ${m2(supNum)} m² de referencia:` : ''}
                </p>
                {acm.propuesta && (
                  <div className="propuesta">
                    <div>
                      <span>Mínimo</span>
                      <b>{plata(acm.propuesta.minimo, moneda)}</b>
                    </div>
                    <div className="sug">
                      <span>Sugerido</span>
                      <b>{plata(acm.propuesta.sugerido, moneda)}</b>
                    </div>
                    <div>
                      <span>Máximo</span>
                      <b>{plata(acm.propuesta.maximo, moneda)}</b>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="vacio-lista">El cálculo aparece cuando hay comparables con superficie y precio.</p>
            )}
          </section>

          {/* 3. Valores */}
          <FormValores
            t={t}
            editar={editar}
            moneda={moneda}
            setMoneda={setMoneda}
            supRef={supRef}
            setSupRef={setSupRef}
            dolar={dolar}
            setDolar={setDolar}
            otraMoneda={otraMoneda}
            propuesta={acm.propuesta}
          />
        </div>

        <aside className="col-lateral" aria-label="Datos de la tasación">
          <section className="card" aria-labelledby="t-visita">
            <h2 id="t-visita">Visita</h2>
            <dl className="dl">
              <dt>Cuándo</dt>
              <dd>{t.fechaVisita ? fechaHora(t.fechaVisita) : <span className="note">Sin fecha</span>}</dd>
              <dt>Quién tasa</dt>
              <dd>{t.tasador?.nombre ?? <span className="note">Sin asignar</span>}</dd>
              {t.oportunidadId && t.propietario && (
                <>
                  <dt>Oportunidad</dt>
                  <dd>
                    <Link className="ln2" href={`/personas/${t.propietario.id}#op-${t.oportunidadId}`}>
                      Ver en la ficha del propietario
                    </Link>
                  </dd>
                </>
              )}
            </dl>
          </section>

          <section className="card" aria-labelledby="t-prop">
            <h2 id="t-prop">La propiedad</h2>
            <dl className="dl">
              <dt>Tipo</dt>
              <dd>{t.propiedadDatos.tipo}</dd>
              <dt>Sup. cubierta</dt>
              <dd>{t.propiedadDatos.supCubierta ? `${m2(t.propiedadDatos.supCubierta)} m²` : <span className="note">Sin cargar</span>}</dd>
              {t.propiedadDatos.supSemicubierta ? (
                <>
                  <dt>Semicubierta</dt>
                  <dd>{m2(t.propiedadDatos.supSemicubierta)} m²</dd>
                </>
              ) : null}
              {t.propiedadDatos.supTotal ? (
                <>
                  <dt>Sup. total</dt>
                  <dd>{m2(t.propiedadDatos.supTotal)} m²</dd>
                </>
              ) : null}
              <dt>Ambientes</dt>
              <dd>{t.propiedadDatos.ambientes ?? <span className="note">—</span>}</dd>
              {t.propiedadDatos.dormitorios !== null && (
                <>
                  <dt>Dormitorios</dt>
                  <dd>{t.propiedadDatos.dormitorios}</dd>
                </>
              )}
              {t.propiedadDatos.antiguedad !== null && (
                <>
                  <dt>Antigüedad</dt>
                  <dd>{t.propiedadDatos.antiguedad === 0 ? 'A estrenar' : `${t.propiedadDatos.antiguedad} años`}</dd>
                </>
              )}
              {t.propiedadDatos.conservacion && (
                <>
                  <dt>Estado</dt>
                  <dd>{t.propiedadDatos.conservacion}</dd>
                </>
              )}
            </dl>
            <p className="note">
              <Link className="ln2" href={`/propiedades/${t.propiedad.id}`}>
                Completar los datos en la ficha de la propiedad
              </Link>{' '}
              (salen en el informe).
            </p>
          </section>

          <Informes t={t} />
        </aside>
      </div>

      {reprogramable && (
        <DialogoReprogramarTasacion
          abierto={reprogramar}
          onCerrar={() => setReprogramar(false)}
          tasacionId={t.id}
          inicio={t.fechaVisita}
          fin={t.finVisita}
          tasadorId={t.tasador?.id ?? null}
          tasadores={tasadores}
          usuarioId={usuarioId}
          duracionMin={duracionMin}
        />
      )}
      {cancelable && <DialogoCancelar abierto={cancelar} onCerrar={() => setCancelar(false)} tasacionId={t.id} />}
      {editar && <DialogoExterno abierto={externo} onCerrar={() => setExterno(false)} tasacionId={t.id} moneda={moneda} />}
    </>
  );
}

/** Valores finales (corregibles), superficie, dólar, pretendido y conclusiones. */
function FormValores({
  t,
  editar,
  moneda,
  setMoneda,
  supRef,
  setSupRef,
  dolar,
  setDolar,
  otraMoneda,
  propuesta,
}: {
  t: Detalle;
  editar: boolean;
  moneda: Moneda;
  setMoneda: (m: Moneda) => void;
  supRef: string;
  setSupRef: (s: string) => void;
  dolar: string;
  setDolar: (s: string) => void;
  otraMoneda: boolean;
  propuesta: { minimo: number; sugerido: number; maximo: number } | null;
}) {
  const router = useRouter();
  const f = useEnvio();
  const [min, setMin] = useState(aTexto(t.valorMinimo));
  const [sug, setSug] = useState(aTexto(t.valorSugerido));
  const [max, setMax] = useState(aTexto(t.valorMaximo));
  const [pretendido, setPretendido] = useState(aTexto(t.valorPretendido));
  const [conclusiones, setConclusiones] = useState(t.conclusiones ?? '');
  const [guardado, setGuardado] = useState(false);

  // ¿Hay cambios sin guardar? (el informe sale de lo guardado)
  const igual = (s: string, n: number | null) => {
    const x = aNumero(s);
    return x === n || (x === null && n === null);
  };
  const sucio =
    moneda !== t.moneda ||
    !igual(supRef, t.supReferencia) ||
    (otraMoneda && dolar.trim() !== '' && !igual(dolar, t.tipoCambio)) ||
    !igual(min, t.valorMinimo) ||
    !igual(sug, t.valorSugerido) ||
    !igual(max, t.valorMaximo) ||
    !igual(pretendido, t.valorPretendido) ||
    conclusiones.trim() !== (t.conclusiones ?? '');
  const conValores = t.valorMinimo !== null && t.valorSugerido !== null && t.valorMaximo !== null;

  const guardar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    setGuardado(false);
    void f.enviar(async () => {
      const n = leerNumeros({ supReferencia: supRef, tipoCambio: otraMoneda ? dolar : '', valorPretendido: pretendido, valorMinimo: min, valorSugerido: sug, valorMaximo: max });
      await patch(`/api/v1/tasaciones/${t.id}`, { accion: 'valores', moneda, ...n, conclusiones: conclusiones.trim() || null });
      setGuardado(true);
      router.refresh();
    });
  };

  const usarPropuesta = () => {
    if (!propuesta) return;
    setMin(aTexto(propuesta.minimo));
    setSug(aTexto(propuesta.sugerido));
    setMax(aTexto(propuesta.maximo));
    setGuardado(false);
  };

  const pret = aNumero(pretendido);
  const sugNum = aNumero(sug);
  const diferencia = pret && sugNum && !Number.isNaN(pret) && !Number.isNaN(sugNum) ? Math.round(((pret - sugNum) / sugNum) * 100) : null;

  return (
    <section className="card" aria-labelledby="t-valores">
      <div className="titulo-seccion">
        <h2 id="t-valores">Valores e informe</h2>
        {editar && propuesta && (
          <button type="button" className="btn sm" onClick={usarPropuesta}>
            Usar los valores del cálculo
          </button>
        )}
      </div>
      <form method="post" onSubmit={guardar} noValidate className="form-valores">
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <fieldset disabled={!editar} className="grupo">
          <legend className="sr-only">Valores de la tasación</legend>
          <div className="f3 valores">
            <Campo etiqueta={`Mínimo (${moneda})`} nombre="valorMinimo" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} error={f.campos.valorMinimo} />
            <Campo etiqueta={`Sugerido (${moneda})`} nombre="valorSugerido" inputMode="numeric" value={sug} onChange={(e) => setSug(e.target.value)} error={f.campos.valorSugerido} />
            <Campo etiqueta={`Máximo (${moneda})`} nombre="valorMaximo" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} error={f.campos.valorMaximo} />
          </div>
          <div className="f3">
            <Campo
              etiqueta="Moneda"
              nombre="moneda"
              tipo="select"
              value={moneda}
              onChange={(e) => setMoneda(e.target.value as Moneda)}
              opciones={[
                { valor: 'USD', texto: 'Dólares' },
                { valor: 'ARS', texto: 'Pesos' },
              ]}
              error={f.campos.moneda}
            />
            <Campo etiqueta="Sup. de referencia (m²)" nombre="supReferencia" inputMode="decimal" value={supRef} onChange={(e) => setSupRef(e.target.value)} error={f.campos.supReferencia} ayuda="Cubierta más la mitad de la semicubierta." />
            <Campo
              etiqueta="Cuánto pretende el propietario"
              nombre="valorPretendido"
              inputMode="numeric"
              value={pretendido}
              onChange={(e) => setPretendido(e.target.value)}
              error={f.campos.valorPretendido}
              ayuda={diferencia !== null && diferencia !== 0 ? `${Math.abs(diferencia)}% ${diferencia > 0 ? 'por encima' : 'por debajo'} del sugerido.` : undefined}
            />
          </div>
          {otraMoneda && (
            <Campo
              etiqueta="Dólar para convertir"
              nombre="tipoCambio"
              inputMode="decimal"
              value={dolar}
              onChange={(e) => setDolar(e.target.value)}
              placeholder={t.mepHoy ? aTexto(t.mepHoy) : ''}
              error={f.campos.tipoCambio}
              ayuda={t.mepHoy ? `Hay comparables en otra moneda. Si lo dejás vacío se usa el MEP de hoy: $ ${t.mepHoy.toLocaleString('es-AR')}.` : 'Hay comparables en otra moneda y no hay dólar MEP cargado para hoy (Maestros y dólar).'}
            />
          )}
          <Campo
            etiqueta="Conclusiones"
            nombre="conclusiones"
            tipo="area"
            rows={4}
            maxLength={4000}
            value={conclusiones}
            onChange={(e) => setConclusiones(e.target.value)}
            error={f.campos.conclusiones}
            ayuda="Sale en el informe. Por ejemplo: estado general, puntos a favor y en contra, estrategia de precio de publicación."
          />
        </fieldset>
        {editar && (
          <div className="acciones">
            <button type="submit" className="btn p" disabled={f.enviando || !sucio}>
              {f.enviando ? 'Guardando…' : 'Guardar valores'}
            </button>
            <GenerarInforme tasacionId={t.id} habilitado={conValores && !sucio} version={t.informes.length + 1} />
            {guardado && !sucio && (
              <span className="note" role="status">
                Guardado.
              </span>
            )}
            {sucio && conValores && <span className="note">Guardá los cambios antes de generar el informe.</span>}
            {!conValores && !sucio && <span className="note">Para el informe hacen falta los tres valores.</span>}
          </div>
        )}
      </form>
    </section>
  );
}

function GenerarInforme({ tasacionId, habilitado, version }: { tasacionId: number; habilitado: boolean; version: number }) {
  const router = useRouter();
  const f = useEnvio();
  const [hecha, setHecha] = useState<number | null>(null);
  const generar = () =>
    void f.enviar(async () => {
      const r = await post<{ version: number }>(`/api/v1/tasaciones/${tasacionId}/informe`);
      setHecha(r.version);
      router.refresh();
    });
  return (
    <>
      <button type="button" className="btn dk" disabled={!habilitado || f.enviando} onClick={generar}>
        {f.enviando ? 'Generando…' : version > 1 ? `Generar el informe (versión ${version})` : 'Generar el informe PDF'}
      </button>
      {hecha !== null && (
        <span role="status">
          Listo:{' '}
          <a className="ln2" href={`/api/v1/tasaciones/${tasacionId}/informe?version=${hecha}`} target="_blank" rel="noopener">
            abrir el informe (versión {hecha})
          </a>
        </span>
      )}
      {f.error && <AvisoError>{f.error}</AvisoError>}
    </>
  );
}

function Informes({ t }: { t: Detalle }) {
  return (
    <section className="card" aria-labelledby="t-informes">
      <h2 id="t-informes">Informes</h2>
      {t.informes.length === 0 ? (
        <p className="vacio-lista">Todavía no se generó. Se arma con la marca de la inmobiliaria y queda guardada cada versión.</p>
      ) : (
        <ul className="lista-simple informes">
          {t.informes.map((i, n) => (
            <li key={i.id}>
              <a className="ln2" href={`/api/v1/tasaciones/${t.id}/informe?version=${i.version}`} target="_blank" rel="noopener">
                Versión {i.version}
                {n === 0 ? ' (la última)' : ''}
              </a>
              <div className="note">
                {fechaHora(i.creadoEn)}
                {i.generadoPor ? ` · ${i.generadoPor}` : ''} · PDF {kb(i.tamano)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DialogoCancelar({ abierto, onCerrar, tasacionId }: { abierto: boolean; onCerrar: () => void; tasacionId: number }) {
  const router = useRouter();
  const f = useEnvio();
  const cerrar = () => (f.limpiar(), onCerrar());
  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const motivo = String(new FormData(ev.currentTarget).get('motivo') ?? '').trim();
    void f.enviar(async () => {
      await patch(`/api/v1/tasaciones/${tasacionId}`, { accion: 'cancelar', motivo: motivo || null });
      cerrar();
      router.refresh();
    });
  };
  return (
    <Dialogo abierto={abierto} titulo="Cancelar la tasación" onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <p className="note">La tasación queda como registro y se libera el horario del tasador. La oportunidad no cambia de etapa.</p>
        <Campo etiqueta="Motivo" nombre="motivo" tipo="area" rows={2} maxLength={500} error={f.campos.motivo} ayuda="Opcional. Queda en la línea de tiempo." />
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Volver
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Cancelando…' : 'Cancelar tasación'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** Comparable que no está en la cartera: un aviso de un portal, un dato de un colega o un cierre conocido. */
function DialogoExterno({ abierto, onCerrar, tasacionId, moneda }: { abierto: boolean; onCerrar: () => void; tasacionId: number; moneda: Moneda }) {
  const router = useRouter();
  const f = useEnvio();
  const cerrar = () => (f.limpiar(), onCerrar());
  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim();
    void f.enviar(async () => {
      const n = leerNumeros({ supCubierta: s('supCubierta'), precio: s('precio'), ajustePct: s('ajustePct').replace(/^\+/, '').replace('-', '') });
      const signo = s('ajustePct').startsWith('-') ? -1 : 1;
      await post(`/api/v1/tasaciones/${tasacionId}/comparables`, {
        origen: 'externo',
        descripcion: s('descripcion'),
        fuente: s('fuente') || null,
        direccion: s('direccion') || null,
        supCubierta: n.supCubierta,
        precio: n.precio,
        moneda: s('moneda'),
        esCierre: d.get('esCierre') === 'on',
        ajustePct: n.ajustePct === null ? null : signo * n.ajustePct,
      });
      cerrar();
      router.refresh();
    });
  };
  return (
    <Dialogo abierto={abierto} titulo="Agregar comparable externo" onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <Campo etiqueta="Descripción" nombre="descripcion" required maxLength={300} placeholder="Depto 3 amb. con balcón, piso 4" error={f.campos.descripcion} autoFocus />
        <div className="f2">
          <Campo etiqueta="Fuente" nombre="fuente" maxLength={120} placeholder="Zonaprop, un colega…" error={f.campos.fuente} />
          <Campo etiqueta="Dirección o zona" nombre="direccion" maxLength={200} error={f.campos.direccion} ayuda="Opcional. En el informe se muestra tal cual." />
        </div>
        <div className="f3">
          <Campo etiqueta="Sup. cubierta (m²)" nombre="supCubierta" required inputMode="decimal" error={f.campos.supCubierta} />
          <Campo etiqueta="Precio" nombre="precio" required inputMode="numeric" error={f.campos.precio} />
          <Campo
            etiqueta="Moneda"
            nombre="moneda"
            tipo="select"
            defaultValue={moneda}
            opciones={[
              { valor: 'USD', texto: 'Dólares' },
              { valor: 'ARS', texto: 'Pesos' },
            ]}
            error={f.campos.moneda}
          />
        </div>
        <div className="f2">
          <Campo etiqueta="Ajuste %" nombre="ajustePct" inputMode="decimal" placeholder="0" error={f.campos.ajustePct} ayuda={`Entre -${AJUSTE_MAXIMO} y +${AJUSTE_MAXIMO}. Negativo si es mejor que la tasada.`} />
          <div className="checks" style={{ alignSelf: 'center' }}>
            <label className="chk">
              <input type="checkbox" name="esCierre" /> Es precio de cierre (no de oferta)
            </label>
          </div>
        </div>
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Agregando…' : 'Agregar'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
