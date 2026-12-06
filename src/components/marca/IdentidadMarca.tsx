'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import {
  LARGOS,
  LOGO_MAXIMO_BYTES,
  NOMBRE_CABECERA,
  NOMBRE_VARIANTE,
  VARIANTES_LOGO,
  NOMBRE_POSICION,
  NOMBRE_RADIO,
  POSICIONES_MARCA_AGUA,
  normalizarColor,
  revisarDatos,
  type DatosMarca,
  type DetalleManual,
  type FuenteOpcion,
  type LogosVersion,
  type ManualResumen,
  type VarianteLogo,
} from '@/dominio/marca';
import { CABECERAS, RADIOS, esColor, generarTokens } from '@/dominio/tokens-marca';
import { ErrorApi, borrar, patch, post, put, subirArchivo } from '@/lib/api';

interface Props {
  manuales: ManualResumen[];
  detalle: DetalleManual | null;
  pedidoNoEncontrado: boolean;
  fuentes: FuenteOpcion[];
  puedePublicar: boolean;
}

const URL_MANUALES = '/api/v1/marca/manuales';

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function estadoManual(m: ManualResumen): string {
  if (m.versionPublicada === null) return 'Sin publicar todavía';
  return `Versión ${m.versionPublicada} publicada${m.tieneBorrador ? ' · cambios sin publicar' : ''}`;
}

export function IdentidadMarca({ manuales, detalle, pedidoNoEncontrado, fuentes, puedePublicar }: Props) {
  const router = useRouter();
  const [aviso, setAviso] = useState<string | null>(null);
  const accion = useEnvio();

  /** Avisa el resultado y vuelve a leer la pantalla desde el servidor. */
  const hecho = (mensaje: string) => {
    setAviso(mensaje);
    router.refresh();
  };
  /** Acciones de la lista (aplicar, recuperar): el error se muestra arriba. */
  const ejecutar = (fn: () => Promise<unknown>, mensaje: string) =>
    accion.enviar(async () => {
      setAviso(null);
      await fn();
      hecho(mensaje);
    });

  const activos = manuales.filter((m) => !m.archivado);
  const archivados = manuales.filter((m) => m.archivado);

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Identidad de marca</h1>
          <p className="note">Nombre, colores y fuentes que ven tus clientes en el portal y tu equipo en el sistema.</p>
        </div>
      </div>

      {accion.error && <AvisoError>{accion.error}</AvisoError>}
      <p className="sr-only" role="status">
        {aviso}
      </p>
      {aviso && !accion.error && (
        <div className="aviso-ok" aria-hidden="true">
          {aviso}
        </div>
      )}

      <section className="card" aria-labelledby="tit-manuales">
        <header>
          <h2 id="tit-manuales">Manuales de marca</h2>
          <NuevoManual manuales={activos} alCrear={(id) => router.push(`/marca?manual=${id}`)} />
        </header>
        <p className="note">
          Se aplica uno solo a todo el sistema. Los demás quedan guardados para cambiar de imagen cuando quieras (por ejemplo, una campaña).
        </p>
        <ul className="manuales">
          {activos.map((m) => (
            <FilaManual
              key={m.id}
              m={m}
              editando={detalle?.manual.id === m.id}
              puedePublicar={puedePublicar}
              ocupado={accion.enviando}
              alAplicar={() => ejecutar(() => post(`${URL_MANUALES}/${m.id}/aplicar`), `"${m.nombre}" quedó aplicado en todo el sistema.`)}
            />
          ))}
        </ul>
        {archivados.length > 0 && (
          <details className="archivados">
            <summary>Archivados ({archivados.length})</summary>
            <ul className="manuales">
              {archivados.map((m) => (
                <li key={m.id}>
                  <Muestra m={m} />
                  <span className="manual-txt">
                    <b>{m.nombre}</b>
                    <span className="note">{estadoManual(m)}</span>
                  </span>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={accion.enviando}
                    onClick={() => ejecutar(() => post(`${URL_MANUALES}/${m.id}/archivar`, { archivado: false }), `"${m.nombre}" volvió a la lista.`)}
                  >
                    Recuperar
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {pedidoNoEncontrado && <AvisoError>No encontramos ese manual. Elegí uno de la lista.</AvisoError>}
      {detalle && (
        <Editor
          detalle={detalle}
          fuentes={fuentes}
          puedePublicar={puedePublicar}
          ocupado={accion.enviando}
          hecho={hecho}
        />
      )}
    </>
  );
}

function Muestra({ m }: { m: Pick<ManualResumen, 'colorPrimario' | 'colorSecundario'> }) {
  return (
    <span className="manual-muestra" aria-hidden="true">
      <span style={{ background: m.colorPrimario }} />
      <span style={{ background: m.colorSecundario }} />
    </span>
  );
}

function FilaManual(p: { m: ManualResumen; editando: boolean; puedePublicar: boolean; ocupado: boolean; alAplicar: () => void }) {
  const { m } = p;
  return (
    <li className={p.editando ? 'on' : undefined}>
      <Muestra m={m} />
      <span className="manual-txt">
        <b>{m.nombre}</b>
        <span className="note">
          {m.nombreComercial ? `${m.nombreComercial} · ` : ''}
          {estadoManual(m)}
        </span>
      </span>
      {m.aplicado ? (
        <EstadoChip tipo="positivo">Aplicado</EstadoChip>
      ) : p.puedePublicar && m.versionPublicada !== null ? (
        <button type="button" className="btn sm" disabled={p.ocupado} onClick={p.alAplicar}>
          Aplicar
        </button>
      ) : (
        <span />
      )}
      <Link className="btn sm" href={`/marca?manual=${m.id}`} scroll={false} aria-current={p.editando ? 'true' : undefined}>
        {p.editando ? 'Editando' : 'Editar'}
        <span className="sr-only"> {m.nombre}</span>
      </Link>
    </li>
  );
}

function NuevoManual({ manuales, alCrear }: { manuales: ManualResumen[]; alCrear: (id: number) => void }) {
  const [abierto, setAbierto] = useState(false);
  const f = useEnvio();
  const aplicado = manuales.find((m) => m.aplicado);

  if (!abierto) {
    return (
      <button type="button" className="btn sm dk" onClick={() => setAbierto(true)}>
        + Nuevo manual
      </button>
    );
  }
  return (
    <form
      className="nuevo-manual"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const copiarDe = Number(d.get('copiarDe'));
        f.enviar(async () => {
          const r = await post<{ id: number }>(URL_MANUALES, {
            nombre: String(d.get('nombre') ?? ''),
            descripcion: String(d.get('descripcion') ?? '') || null,
            ...(copiarDe ? { copiarDe } : {}),
          });
          setAbierto(false);
          alCrear(r.id);
        });
      }}
    >
      <Campo etiqueta="Nombre del manual" nombre="nombre" required maxLength={LARGOS.nombreManual} autoFocus error={f.campos.nombre} placeholder="Ej.: Campaña de verano" />
      <Campo etiqueta="Descripción (opcional)" nombre="descripcion" maxLength={LARGOS.descripcion} error={f.campos.descripcion} />
      <Campo
        tipo="select"
        etiqueta="Empezar desde"
        nombre="copiarDe"
        defaultValue={aplicado ? String(aplicado.id) : ''}
        ayuda="Se copian los colores y fuentes. Después los cambiás."
        opciones={[{ valor: '', texto: 'Manual de VectixIA' }, ...manuales.map((m) => ({ valor: String(m.id), texto: m.nombre }))]}
      />
      {f.error && <AvisoError>{f.error}</AvisoError>}
      <div className="acciones">
        <button type="submit" className="btn sm p" disabled={f.enviando}>
          {f.enviando ? 'Creando…' : 'Crear manual'}
        </button>
        <button type="button" className="btn sm" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

type Hecho = (mensaje: string) => void;

function Editor({ detalle, fuentes, puedePublicar, ocupado, hecho }: { detalle: DetalleManual; fuentes: FuenteOpcion[]; puedePublicar: boolean; ocupado: boolean; hecho: Hecho }) {
  const { manual } = detalle;
  const [d, setD] = useState<DatosMarca>(detalle.datos);
  const guardado = useEnvio();
  const sinGuardar = JSON.stringify(d) !== JSON.stringify(detalle.datos);
  const claves = useMemo(() => fuentes.map((f) => f.clave), [fuentes]);
  const revision = useMemo(() => revisarDatos(d, claves), [d, claves]);
  const colorMal = !esColor(d.colorPrimario) || !esColor(d.colorSecundario) || !esColor(d.colorFondo) || !esColor(d.colorTexto);
  const url = `${URL_MANUALES}/${manual.id}`;
  const cambiar = <K extends keyof DatosMarca>(k: K, v: DatosMarca[K]) => setD((x) => ({ ...x, [k]: v }));

  const guardar = () => put(`${url}/borrador`, d);
  const urls = useMemo(() => urlsLogos(url, detalle.logos), [url, detalle.logos]);
  const hayBorrador = detalle.estado === 'borrador';
  const puedeDescartar = (hayBorrador && manual.versionPublicada !== null) || sinGuardar;

  return (
    <section className="editor-marca" aria-labelledby="tit-editando">
      <div className="bar">
        <h2 id="tit-editando" className="editando">
          Editando: {manual.nombre}
        </h2>
        <div className="acciones">
          {hayBorrador || sinGuardar ? (
            <EstadoChip tipo="en-curso">{sinGuardar ? 'Cambios sin guardar' : 'Borrador sin publicar'}</EstadoChip>
          ) : (
            <EstadoChip tipo="positivo">Versión {detalle.version} publicada</EstadoChip>
          )}
          {manual.aplicado && <EstadoChip tipo="pendiente">Se ve en todo el sistema</EstadoChip>}
        </div>
      </div>

      {manual.archivado && <AvisoError>Este manual está archivado: recuperalo desde la lista para editarlo o aplicarlo.</AvisoError>}
      <div className="marca-cols">
        <form
          className="card stk"
          onSubmit={(e) => {
            e.preventDefault();
            guardado.enviar(async () => {
              await guardar();
              hecho('Borrador guardado. Publicalo cuando esté listo.');
            });
          }}
        >
          <fieldset>
            <legend>Nombre</legend>
            <Campo
              etiqueta="Nombre comercial"
              nombre="nombreComercial"
              value={d.nombreComercial}
              maxLength={LARGOS.nombreComercial}
              onChange={(e) => cambiar('nombreComercial', e.currentTarget.value)}
              error={guardado.campos.nombreComercial}
              ayuda="Aparece en el título de las páginas, los correos y los PDF."
            />
            <Campo etiqueta="Eslogan (opcional)" nombre="eslogan" value={d.eslogan} maxLength={LARGOS.eslogan} onChange={(e) => cambiar('eslogan', e.currentTarget.value)} />
          </fieldset>

          <fieldset>
            <legend>Logos</legend>
            <p className="note">PNG o JPG de hasta 2 MB, idealmente con fondo transparente. Se guardan en el borrador y se ven en todo el sistema al publicar.</p>
            <div className="logos">
              {VARIANTES_LOGO.map((v) => (
                <CajaLogo
                  key={v}
                  variante={v}
                  urls={urls}
                  propio={detalle.logos[v] !== null}
                  ocupado={ocupado || guardado.enviando}
                  antes={async () => {
                    // Subir un logo recarga el editor: los cambios sin guardar se guardan primero.
                    if (!sinGuardar) return;
                    if (colorMal) throw new ErrorApi(400, 'validacion', 'Corregí los colores marcados (o descartá los cambios) antes de cambiar un logo.');
                    await guardar();
                  }}
                  url={`${url}/logos/${v}`}
                  hecho={hecho}
                />
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Colores</legend>
            <div className="colores">
              {(
                [
                  ['colorPrimario', 'Primario', 'Títulos, menú y botones principales.'],
                  ['colorSecundario', 'Secundario', 'Acentos y botón destacado.'],
                  ['colorFondo', 'Fondo', 'Fondo de las pantallas.'],
                  ['colorTexto', 'Texto', 'Texto común.'],
                ] as const
              ).map(([k, etiqueta, ayuda]) => (
                <SelectorColor key={k} etiqueta={etiqueta} ayuda={ayuda} valor={d[k]} error={guardado.campos[k]} alCambiar={(v) => cambiar(k, v)} />
              ))}
            </div>
            <Revision errores={revision.errores} avisos={revision.avisos} />
          </fieldset>

          <fieldset>
            <legend>Tipografía y estilo</legend>
            <div className="g2-igual">
              <Campo tipo="select" etiqueta="Fuente de títulos" nombre="fuenteTitulos" value={d.fuenteTitulos} onChange={(e) => cambiar('fuenteTitulos', e.currentTarget.value)} opciones={fuentes.map((f) => ({ valor: f.clave, texto: f.nombre }))} />
              <Campo tipo="select" etiqueta="Fuente de texto" nombre="fuenteTexto" value={d.fuenteTexto} onChange={(e) => cambiar('fuenteTexto', e.currentTarget.value)} opciones={fuentes.map((f) => ({ valor: f.clave, texto: f.nombre }))} />
              <Campo
                tipo="select"
                etiqueta="Bordes"
                nombre="radioBordes"
                value={d.radioBordes}
                onChange={(e) => cambiar('radioBordes', e.currentTarget.value as DatosMarca['radioBordes'])}
                opciones={RADIOS.map((r) => ({ valor: r, texto: NOMBRE_RADIO[r] }))}
              />
              <Campo
                tipo="select"
                etiqueta="Cabecera del portal"
                nombre="estiloCabecera"
                value={d.estiloCabecera}
                onChange={(e) => cambiar('estiloCabecera', e.currentTarget.value as DatosMarca['estiloCabecera'])}
                opciones={CABECERAS.map((c) => ({ valor: c, texto: NOMBRE_CABECERA[c] }))}
              />
            </div>
          </fieldset>

          <fieldset>
            <legend>Fotos y documentos</legend>
            <label className="check">
              <input type="checkbox" checked={d.marcaAguaActiva} onChange={(e) => cambiar('marcaAguaActiva', e.currentTarget.checked)} />
              Marca de agua en las fotos de las propiedades
            </label>
            {d.marcaAguaActiva && (
              <div className="g2-igual">
                <Campo
                  tipo="select"
                  etiqueta="Posición"
                  nombre="marcaAguaPosicion"
                  value={d.marcaAguaPosicion}
                  onChange={(e) => cambiar('marcaAguaPosicion', e.currentTarget.value as DatosMarca['marcaAguaPosicion'])}
                  opciones={POSICIONES_MARCA_AGUA.map((p) => ({ valor: p, texto: NOMBRE_POSICION[p] }))}
                />
                <div className="fld">
                  <label htmlFor="opacidad-marca-agua">Opacidad: {d.marcaAguaOpacidad} %</label>
                  <input
                    id="opacidad-marca-agua"
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={d.marcaAguaOpacidad}
                    onChange={(e) => cambiar('marcaAguaOpacidad', Number(e.currentTarget.value))}
                  />
                </div>
              </div>
            )}
            <label className="check">
              <input type="checkbox" checked={d.mostrarDesarrolladoPor} onChange={(e) => cambiar('mostrarDesarrolladoPor', e.currentTarget.checked)} />
              Mostrar &quot;Desarrollado por VectixIA Inmora&quot; en el pie del portal
            </label>
          </fieldset>

          {guardado.error && <AvisoError>{guardado.error}</AvisoError>}
          <div className="acciones">
            <button type="submit" className="btn" disabled={ocupado || guardado.enviando || !sinGuardar || colorMal}>
              {guardado.enviando ? 'Guardando…' : 'Guardar borrador'}
            </button>
            {puedePublicar && (
              <button
                type="button"
                className="btn p"
                disabled={ocupado || guardado.enviando || colorMal || revision.errores.length > 0 || (!sinGuardar && !hayBorrador)}
                title={revision.errores.length ? 'Corregí los errores marcados antes de publicar.' : undefined}
                onClick={() =>
                  guardado.enviar(async () => {
                    if (sinGuardar) await guardar();
                    await post(`${url}/publicar`);
                    hecho(manual.aplicado ? 'Publicado. Ya se ve en todo el sistema.' : 'Publicado. Aplicalo desde la lista para usarlo en todo el sistema.');
                  })
                }
              >
                {sinGuardar ? 'Guardar y publicar' : 'Publicar'}
              </button>
            )}
            {puedeDescartar && (
              <button
                type="button"
                className="btn"
                disabled={ocupado || guardado.enviando}
                onClick={() => {
                  if (hayBorrador && manual.versionPublicada !== null) {
                    if (!window.confirm('¿Descartar los cambios sin publicar? Vuelve a quedar la versión publicada.')) return;
                    void guardado.enviar(async () => {
                      await borrar(`${url}/borrador`);
                      hecho('Cambios descartados.');
                    });
                  } else {
                    setD(detalle.datos);
                  }
                }}
              >
                Descartar cambios
              </button>
            )}
          </div>
          {!puedePublicar && <p className="note">Publicar y aplicar lo hace alguien con permiso de publicación (por ejemplo, el administrador).</p>}
        </form>

        <div className="stk">
          <VistaPrevia d={d} hayErrores={revision.errores.length > 0} urls={urls} logos={detalle.logos} />
          <DatosDelManual detalle={detalle} ocupado={ocupado} hecho={hecho} />
          {detalle.historial.length > 0 && (
            <details className="card historial">
              <summary>Historial de versiones</summary>
              <ol>
                {detalle.historial.map((v) => (
                  <li key={v.version}>
                    <b>Versión {v.version}</b>{' '}
                    {v.estado === 'borrador'
                      ? `· borrador, guardado el ${fecha(v.actualizadoEn)}`
                      : `· ${v.estado === 'publicada' ? 'publicada' : 'reemplazada'}${v.publicadoEn ? ` el ${fecha(v.publicadoEn)}` : ''}${v.publicadoPor ? ` por ${v.publicadoPor}` : ''}`}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}

function SelectorColor(p: { etiqueta: string; ayuda: string; valor: string; error?: string; alCambiar: (v: string) => void }) {
  const [texto, setTexto] = useState(p.valor);
  const valido = esColor(normalizarColor(texto));
  const id = `color-${p.etiqueta.toLowerCase()}`;
  return (
    <div className="fld color">
      <label htmlFor={id}>{p.etiqueta}</label>
      <div className="color-fila">
        <input
          type="color"
          aria-label={`${p.etiqueta}: elegir en la paleta`}
          value={esColor(p.valor) ? p.valor.toLowerCase() : '#000000'}
          onChange={(e) => {
            const v = e.currentTarget.value.toUpperCase();
            setTexto(v);
            p.alCambiar(v);
          }}
        />
        <input
          id={id}
          value={texto}
          maxLength={9}
          spellCheck={false}
          aria-invalid={!valido || p.error ? true : undefined}
          aria-describedby={`${id}-ayuda`}
          onChange={(e) => {
            const v = e.currentTarget.value;
            setTexto(v);
            p.alCambiar(esColor(normalizarColor(v)) ? normalizarColor(v) : v);
          }}
          onBlur={() => valido && setTexto(normalizarColor(texto))}
        />
      </div>
      <span id={`${id}-ayuda`} className={valido ? 'ayuda' : 'error'}>
        {valido ? p.ayuda : 'Usá el formato #RRGGBB (por ejemplo, #142B4A).'}
      </span>
    </div>
  );
}

function Revision({ errores, avisos }: { errores: string[]; avisos: string[] }) {
  if (!errores.length && !avisos.length) {
    return (
      <p className="revision">
        <EstadoChip tipo="positivo">Contraste correcto</EstadoChip>
      </p>
    );
  }
  return (
    <ul className="revision" aria-live="polite">
      {errores.map((e) => (
        <li key={e}>
          <EstadoChip tipo="atencion">Corregir</EstadoChip> {e}
        </li>
      ))}
      {avisos.map((a) => (
        <li key={a}>
          <EstadoChip tipo="en-curso">Aviso</EstadoChip> {a}
        </li>
      ))}
    </ul>
  );
}

/** Portal en miniatura con los tokens que generaría esta marca (los mismos que usa el sistema). */
function VistaPrevia({ d, hayErrores, urls, logos }: { d: DatosMarca; hayErrores: boolean; urls: Record<VarianteLogo, string>; logos: LogosVersion }) {
  const tokens = useMemo(() => generarTokens(d), [d]);
  return (
    <section className="card" aria-labelledby="tit-vista">
      <header>
        <h2 id="tit-vista">Vista previa del portal</h2>
      </header>
      {hayErrores && <p className="note">Con estos colores el sistema usaría la marca de VectixIA: corregí lo marcado para ver la tuya.</p>}
      <div className="vista-previa" style={tokens as React.CSSProperties} aria-hidden="true">
        <div className="vp-cab">
          {logos.principal ? (
            // Sobre cabecera oscura o de color va el logo negativo (si falta, el principal).
            // eslint-disable-next-line @next/next/no-img-element
            <img className="vp-logo" src={tokens['--marca-cabecera-logo'] === 'negativo' ? urls.negativo : urls.principal} alt="" />
          ) : (
            <b>{d.nombreComercial || 'Tu inmobiliaria'}</b>
          )}
          <span>Comprar · Alquilar · Tasar</span>
        </div>
        <div className="vp-cuerpo">
          <p className="vp-tit">{d.eslogan || 'Encontrá tu próximo hogar'}</p>
          <div className="vp-tarjeta">
            <div className="vp-foto">
              {d.marcaAguaActiva && (
                <span className={`vp-agua ${d.marcaAguaPosicion}`} style={{ opacity: d.marcaAguaOpacidad / 100 }}>
                  {d.nombreComercial || 'Marca'}
                </span>
              )}
            </div>
            <div className="vp-datos">
              <span className="vp-etiqueta">Venta</span>
              <b>Departamento de 3 ambientes</b>
              <span className="vp-suave">Ejemplo · 75 m² · 2 dormitorios</span>
              <span className="vp-precio">USD 98.000</span>
              <span className="vp-botones">
                <span className="vp-btn p">Consultar</span>
                <span className="vp-btn s">Agendar visita</span>
              </span>
            </div>
          </div>
          <p>
            Texto de ejemplo con un <u>enlace</u> para ver cómo se lee.
          </p>
        </div>
        {d.mostrarDesarrolladoPor && <div className="vp-pie">Desarrollado por VectixIA Inmora</div>}
      </div>
    </section>
  );
}

function DatosDelManual({ detalle, ocupado, hecho }: { detalle: DetalleManual; ocupado: boolean; hecho: Hecho }) {
  const { manual } = detalle;
  const f = useEnvio();
  const url = `${URL_MANUALES}/${manual.id}`;
  return (
    <details className="card">
      <summary>Nombre y archivo del manual</summary>
      <form
        className="stk"
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(e.currentTarget);
          f.enviar(async () => {
            await patch(url, { nombre: String(datos.get('nombre') ?? ''), descripcion: String(datos.get('descripcion') ?? '') || null });
            hecho('Datos del manual guardados.');
          });
        }}
      >
        <Campo etiqueta="Nombre del manual" nombre="nombre" defaultValue={manual.nombre} required maxLength={LARGOS.nombreManual} error={f.campos.nombre} />
        <Campo tipo="area" etiqueta="Descripción" nombre="descripcion" defaultValue={manual.descripcion ?? ''} maxLength={LARGOS.descripcion} />
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="acciones">
          <button type="submit" className="btn sm" disabled={ocupado || f.enviando}>
            Guardar nombre
          </button>
          {!manual.aplicado && (
            <button
              type="button"
              className="btn sm"
              disabled={ocupado || f.enviando}
              onClick={() => {
                if (!window.confirm(`¿Archivar "${manual.nombre}"? Lo podés recuperar después.`)) return;
                void f.enviar(async () => {
                  await post(`${url}/archivar`, { archivado: true });
                  hecho(`"${manual.nombre}" quedó archivado.`);
                });
              }}
            >
              Archivar manual
            </button>
          )}
        </div>
        {manual.aplicado && <p className="note">El manual aplicado no se puede archivar: aplicá otro primero.</p>}
      </form>
    </details>
  );
}


const LOGOS_VECTIXIA: Record<VarianteLogo, string> = {
  principal: '/marca/logo-horizontal-transparente.png',
  negativo: '/marca/logo-vectixia-blanco.png',
  isotipo: '/marca/logo-isotipo-transparente.png',
};

/** Imagen que se usaría en cada lugar: la propia; si falta negativo o isotipo, el principal propio; si no, la de VectixIA. */
function urlsLogos(base: string, logos: LogosVersion): Record<VarianteLogo, string> {
  const propia = (v: VarianteLogo) => `${base}/logos/${v}?v=${encodeURIComponent(logos[v]!.split('/').pop()!)}`;
  const de = (v: VarianteLogo) => (logos[v] ? propia(v) : logos.principal ? propia('principal') : LOGOS_VECTIXIA[v]);
  return { principal: de('principal'), negativo: de('negativo'), isotipo: de('isotipo') };
}

function CajaLogo(p: {
  variante: VarianteLogo;
  urls: Record<VarianteLogo, string>;
  propio: boolean;
  ocupado: boolean;
  antes: () => Promise<void>;
  url: string;
  hecho: Hecho;
}) {
  const archivo = useRef<HTMLInputElement>(null);
  const f = useEnvio();
  const { titulo, ayuda } = NOMBRE_VARIANTE[p.variante];
  const id = `logo-${p.variante}`;
  const ocupado = p.ocupado || f.enviando;

  function elegido(e: React.ChangeEvent<HTMLInputElement>) {
    const elegido = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!elegido) return;
    void f.enviar(async () => {
      if (elegido.size > LOGO_MAXIMO_BYTES) throw new ErrorApi(400, 'validacion', 'El logo supera los 2 MB. Exportalo más liviano.');
      await p.antes();
      const datos = new FormData();
      datos.append('archivo', elegido);
      await subirArchivo(p.url, datos);
      p.hecho(`${titulo} cargado en el borrador. Publicá para usarlo en todo el sistema.`);
    });
  }

  return (
    <div className="logo-caja" role="group" aria-labelledby={`${id}-tit`}>
      <div className={`logo-vista${p.variante === 'negativo' ? ' oscuro' : ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.urls[p.variante]} alt={`${titulo} actual`} />
      </div>
      <b id={`${id}-tit`}>{titulo}</b>
      <span className="note">{p.propio ? 'Propio' : p.variante !== 'principal' && p.urls[p.variante].includes('/logos/principal') ? 'Se usa el principal' : 'El de VectixIA'}</span>
      <span className="ayuda">{ayuda}</span>
      <input ref={archivo} id={id} type="file" accept="image/png,image/jpeg" className="sr-only" tabIndex={-1} onChange={elegido} />
      <div className="acciones">
        <button type="button" className="btn sm" disabled={ocupado} onClick={() => archivo.current?.click()}>
          {f.enviando ? 'Subiendo…' : p.propio ? 'Cambiar' : 'Subir'}
          <span className="sr-only"> {titulo.toLowerCase()}</span>
        </button>
        {p.propio && (
          <button
            type="button"
            className="btn sm"
            disabled={ocupado}
            onClick={() =>
              f.enviar(async () => {
                await p.antes();
                await borrar(p.url);
                p.hecho(`${titulo}: vuelve el ${p.variante === 'principal' ? 'de VectixIA' : 'logo de respaldo'} al publicar.`);
              })
            }
          >
            Quitar<span className="sr-only"> {titulo.toLowerCase()}</span>
          </button>
        )}
      </div>
      {f.error && (
        <span className="error" role="alert">
          {f.error}
        </span>
      )}
    </div>
  );
}
