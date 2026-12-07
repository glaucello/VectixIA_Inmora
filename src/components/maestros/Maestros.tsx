'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { enArgentina, NOMBRE_FUENTE, type Cotizacion } from '@/dominio/cotizaciones';
import {
  GRUPOS_AMENITY,
  HIJOS_PERMITIDOS,
  LARGOS_MAESTROS as L,
  NOMBRE_GRUPO,
  NOMBRE_TIPO_MOTIVO,
  NOMBRE_TIPO_UBICACION,
  TIPOS_MOTIVO,
  type Amenity,
  type Maestros as DatosMaestros,
  type Motivo,
  type TipoPropiedad,
  type Ubicacion,
} from '@/dominio/maestros';
import { api, borrar, patch, post } from '@/lib/api';

export type Pestana = 'tipos' | 'amenities' | 'motivos' | 'ubicaciones' | 'dolar';

interface Props {
  inicial: Pestana;
  maestros: DatosMaestros;
  provincias: Ubicacion[];
  dolar: { vigente: Cotizacion | null; ultimas: Cotizacion[] };
}

type Hecho = (m: string) => void;

const pesos = (n: number) => n.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function Maestros({ inicial, maestros, provincias, dolar }: Props) {
  const router = useRouter();
  const [pestana, setPestana] = useState<Pestana>(inicial);
  const [aviso, setAviso] = useState<string | null>(null);
  const hecho: Hecho = (m) => {
    setAviso(m);
    router.refresh();
  };
  const cambiar = (p: Pestana) => {
    setPestana(p);
    setAviso(null);
    // La pestaña queda en la dirección (el aviso de "sin cotización" enlaza a la del dólar).
    window.history.replaceState(null, '', `/maestros?pestana=${p}`);
  };

  const pestanas: [Pestana, string][] = [
    ['tipos', `Tipos de propiedad (${maestros.tipos.length})`],
    ['amenities', `Características (${maestros.amenities.length})`],
    ['motivos', `Motivos (${maestros.motivos.length})`],
    ['ubicaciones', 'Ubicaciones'],
    ['dolar', 'Dólar MEP'],
  ];

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Maestros y dólar</h1>
          <p className="note">Las listas que usan las propiedades, los embudos y el portal. Nada se borra: lo que ya no se usa se desactiva y deja de ofrecerse.</p>
        </div>
      </div>

      <p className="sr-only" role="status">
        {aviso}
      </p>
      {aviso && (
        <div className="aviso-ok" aria-hidden="true">
          {aviso}
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Maestros">
        {pestanas.map(([k, t]) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${k}`}
            aria-selected={pestana === k}
            aria-controls={`panel-${k}`}
            className={pestana === k ? 'on' : undefined}
            onClick={() => cambiar(k)}
          >
            {t}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`tab-${pestana}`}>
        {pestana === 'tipos' && <Tipos lista={maestros.tipos} hecho={hecho} />}
        {pestana === 'amenities' && <Amenities lista={maestros.amenities} hecho={hecho} />}
        {pestana === 'motivos' && <Motivos lista={maestros.motivos} hecho={hecho} />}
        {pestana === 'ubicaciones' && <Ubicaciones provincias={provincias} hecho={hecho} />}
        {pestana === 'dolar' && <Dolar {...dolar} hecho={hecho} />}
      </div>
    </>
  );
}

// ---------- Piezas comunes ----------

function Estado({ activo }: { activo: boolean }) {
  return activo ? <EstadoChip tipo="positivo">Activo</EstadoChip> : <EstadoChip tipo="negativo">Inactivo</EstadoChip>;
}

function Casilla({ nombre, etiqueta, inicial, ayuda }: { nombre: string; etiqueta: string; inicial: boolean; ayuda?: string }) {
  return (
    <div>
      <label className="check">
        <input type="checkbox" name={nombre} defaultChecked={inicial} />
        <span>{etiqueta}</span>
      </label>
      {ayuda && <span className="ayuda">{ayuda}</span>}
    </div>
  );
}

function Botones({ enviando, nuevo, alCancelar }: { enviando: boolean; nuevo: boolean; alCancelar: () => void }) {
  return (
    <div className="acciones">
      <button type="button" className="btn" onClick={alCancelar}>
        Cancelar
      </button>
      <button type="submit" className="btn p" disabled={enviando}>
        {enviando ? 'Guardando…' : nuevo ? 'Agregar' : 'Guardar cambios'}
      </button>
    </div>
  );
}

const marcado = (d: FormData, n: string) => d.get(n) === 'on';
const numero = (d: FormData, n: string) => Number(d.get(n) ?? 0);

/** Lista editable con su diálogo (alta y edición). */
function useEditor<T>() {
  const [editando, setEditando] = useState<T | 'nuevo' | null>(null);
  return { editando, abrir: setEditando, cerrar: () => setEditando(null), nuevo: editando === 'nuevo', item: editando === 'nuevo' ? null : editando };
}

// ---------- Tipos de propiedad ----------

function Tipos({ lista, hecho }: { lista: TipoPropiedad[]; hecho: Hecho }) {
  const ed = useEditor<TipoPropiedad>();
  const f = useEnvio();
  const t = ed.item;
  return (
    <section className="card" aria-labelledby="tit-tipos">
      <header>
        <div>
          <h2 id="tit-tipos">Tipos de propiedad</h2>
          <p className="note">El orden es el de los filtros del portal y los formularios. La dirección del portal (/venta/departamento) no cambia al renombrar.</p>
        </div>
        <button type="button" className="btn sm dk" onClick={() => ed.abrir('nuevo')}>
          + Agregar tipo
        </button>
      </header>
      <div className="tw">
        <table>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Ambientes</th>
              <th scope="col">Orden</th>
              <th scope="col">Estado</th>
              <th scope="col">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lista.map((x) => (
              <tr key={x.id}>
                <td>
                  <b className="persona">{x.nombre}</b>
                </td>
                <td>{x.usaAmbientes ? 'Sí' : <span className="note">No</span>}</td>
                <td>{x.orden}</td>
                <td>
                  <Estado activo={x.activo} />
                </td>
                <td>
                  <div className="acciones fin">
                    <button type="button" className="btn sm" onClick={() => (f.limpiar(), ed.abrir(x))}>
                      Editar<span className="sr-only"> {x.nombre}</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialogo abierto={ed.editando !== null} titulo={ed.nuevo ? 'Agregar tipo de propiedad' : `Editar ${t?.nombre ?? ''}`} onCerrar={ed.cerrar}>
        {ed.editando !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const datos = { nombre: String(d.get('nombre') ?? ''), orden: numero(d, 'orden'), usaAmbientes: marcado(d, 'usaAmbientes'), activo: marcado(d, 'activo') };
              void f.enviar(async () => {
                if (t) await patch(`/api/v1/maestros/tipos/${t.id}`, datos);
                else await post('/api/v1/maestros/tipos', datos);
                ed.cerrar();
                hecho(t ? `Tipo "${datos.nombre}" guardado.` : `Tipo "${datos.nombre}" agregado.`);
              });
            }}
          >
            <Campo etiqueta="Nombre" nombre="nombre" required maxLength={L.tipo} defaultValue={t?.nombre} autoComplete="off" error={f.campos.nombre} />
            <Campo etiqueta="Orden" nombre="orden" inputMode="numeric" pattern="\d{1,3}" required defaultValue={String(t?.orden ?? (lista.at(-1)?.orden ?? 0) + 10)} error={f.campos.orden} ayuda="Número de 0 a 999; los más bajos van primero." />
            <Casilla nombre="usaAmbientes" etiqueta="Se describe por ambientes" inicial={t?.usaAmbientes ?? true} ayuda="Departamentos y casas sí; lotes y cocheras no." />
            <Casilla nombre="activo" etiqueta="Activo (se ofrece en formularios y filtros)" inicial={t?.activo ?? true} />
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <Botones enviando={f.enviando} nuevo={ed.nuevo} alCancelar={ed.cerrar} />
          </form>
        )}
      </Dialogo>
    </section>
  );
}

// ---------- Características (amenities) ----------

function Amenities({ lista, hecho }: { lista: Amenity[]; hecho: Hecho }) {
  const ed = useEditor<Amenity>();
  const f = useEnvio();
  const a = ed.item;
  return (
    <section className="card" aria-labelledby="tit-amenities">
      <header>
        <div>
          <h2 id="tit-amenities">Características</h2>
          <p className="note">Lo que se tilda en cada propiedad. Las marcadas como filtro aparecen en la búsqueda del portal.</p>
        </div>
        <button type="button" className="btn sm dk" onClick={() => ed.abrir('nuevo')}>
          + Agregar característica
        </button>
      </header>
      {GRUPOS_AMENITY.map((g) => {
        const delGrupo = lista.filter((x) => x.grupo === g);
        if (!delGrupo.length) return null;
        return (
          <div className="tw" key={g}>
            <table>
              <caption className="crumb" style={{ textAlign: 'left', fontWeight: 600 }}>
                {NOMBRE_GRUPO[g]} ({delGrupo.length})
              </caption>
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Filtro del portal</th>
                  <th scope="col">Orden</th>
                  <th scope="col">Estado</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {delGrupo.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <b className="persona">{x.nombre}</b>
                    </td>
                    <td>{x.esFiltro ? 'Sí' : <span className="note">No</span>}</td>
                    <td>{x.orden}</td>
                    <td>
                      <Estado activo={x.activo} />
                    </td>
                    <td>
                      <div className="acciones fin">
                        <button type="button" className="btn sm" onClick={() => (f.limpiar(), ed.abrir(x))}>
                          Editar<span className="sr-only"> {x.nombre}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      <Dialogo abierto={ed.editando !== null} titulo={ed.nuevo ? 'Agregar característica' : `Editar ${a?.nombre ?? ''}`} onCerrar={ed.cerrar}>
        {ed.editando !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const datos = {
                nombre: String(d.get('nombre') ?? ''),
                grupo: String(d.get('grupo')),
                esFiltro: marcado(d, 'esFiltro'),
                orden: numero(d, 'orden'),
                activo: marcado(d, 'activo'),
              };
              void f.enviar(async () => {
                if (a) await patch(`/api/v1/maestros/amenities/${a.id}`, datos);
                else await post('/api/v1/maestros/amenities', datos);
                ed.cerrar();
                hecho(a ? `"${datos.nombre}" guardada.` : `"${datos.nombre}" agregada.`);
              });
            }}
          >
            <Campo etiqueta="Nombre" nombre="nombre" required maxLength={L.amenity} defaultValue={a?.nombre} autoComplete="off" error={f.campos.nombre} />
            <div className="g2-igual">
              <Campo tipo="select" etiqueta="Grupo" nombre="grupo" defaultValue={a?.grupo ?? 'unidad'} opciones={GRUPOS_AMENITY.map((g) => ({ valor: g, texto: NOMBRE_GRUPO[g] }))} error={f.campos.grupo} />
              <Campo etiqueta="Orden" nombre="orden" inputMode="numeric" pattern="\d{1,3}" required defaultValue={String(a?.orden ?? 100)} error={f.campos.orden} />
            </div>
            <Casilla nombre="esFiltro" etiqueta="Usar como filtro en el portal" inicial={a?.esFiltro ?? false} />
            <Casilla nombre="activo" etiqueta="Activa" inicial={a?.activo ?? true} />
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <Botones enviando={f.enviando} nuevo={ed.nuevo} alCancelar={ed.cerrar} />
          </form>
        )}
      </Dialogo>
    </section>
  );
}

// ---------- Motivos ----------

function Motivos({ lista, hecho }: { lista: Motivo[]; hecho: Hecho }) {
  const ed = useEditor<Motivo>();
  const f = useEnvio();
  const m = ed.item;
  return (
    <section className="card" aria-labelledby="tit-motivos">
      <header>
        <div>
          <h2 id="tit-motivos">Motivos</h2>
          <p className="note">Las opciones que se piden al perder una oportunidad, dar de baja una propiedad, cancelar una visita y otros cierres.</p>
        </div>
        <button type="button" className="btn sm dk" onClick={() => ed.abrir('nuevo')}>
          + Agregar motivo
        </button>
      </header>
      {TIPOS_MOTIVO.map((tipo) => {
        const delTipo = lista.filter((x) => x.tipo === tipo);
        return (
          <div className="tw" key={tipo}>
            <table>
              <caption className="crumb" style={{ textAlign: 'left', fontWeight: 600 }}>
                {NOMBRE_TIPO_MOTIVO[tipo]} ({delTipo.length})
              </caption>
              <thead>
                <tr>
                  <th scope="col">Motivo</th>
                  <th scope="col">Orden</th>
                  <th scope="col">Estado</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {delTipo.length === 0 && (
                  <tr>
                    <td colSpan={4} className="note">
                      Sin motivos cargados.
                    </td>
                  </tr>
                )}
                {delTipo.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <b className="persona">{x.nombre}</b>
                    </td>
                    <td>{x.orden}</td>
                    <td>
                      <Estado activo={x.activo} />
                    </td>
                    <td>
                      <div className="acciones fin">
                        <button type="button" className="btn sm" onClick={() => (f.limpiar(), ed.abrir(x))}>
                          Editar<span className="sr-only"> {x.nombre}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      <Dialogo abierto={ed.editando !== null} titulo={ed.nuevo ? 'Agregar motivo' : `Editar ${m?.nombre ?? ''}`} onCerrar={ed.cerrar}>
        {ed.editando !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const datos = { tipo: String(d.get('tipo')), nombre: String(d.get('nombre') ?? ''), orden: numero(d, 'orden'), activo: marcado(d, 'activo') };
              void f.enviar(async () => {
                if (m) await patch(`/api/v1/maestros/motivos/${m.id}`, datos);
                else await post('/api/v1/maestros/motivos', datos);
                ed.cerrar();
                hecho(m ? `Motivo "${datos.nombre}" guardado.` : `Motivo "${datos.nombre}" agregado.`);
              });
            }}
          >
            <Campo tipo="select" etiqueta="Se usa en" nombre="tipo" defaultValue={m?.tipo ?? 'perdida_oportunidad'} opciones={TIPOS_MOTIVO.map((x) => ({ valor: x, texto: NOMBRE_TIPO_MOTIVO[x] }))} error={f.campos.tipo} />
            <Campo etiqueta="Motivo" nombre="nombre" required maxLength={L.motivo} defaultValue={m?.nombre} autoComplete="off" error={f.campos.nombre} />
            <Campo etiqueta="Orden" nombre="orden" inputMode="numeric" pattern="\d{1,3}" required defaultValue={String(m?.orden ?? 100)} error={f.campos.orden} />
            <Casilla nombre="activo" etiqueta="Activo" inicial={m?.activo ?? true} />
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <Botones enviando={f.enviando} nuevo={ed.nuevo} alCancelar={ed.cerrar} />
          </form>
        )}
      </Dialogo>
    </section>
  );
}

// ---------- Ubicaciones ----------

function Ubicaciones({ provincias, hecho }: { provincias: Ubicacion[]; hecho: Hecho }) {
  const [camino, setCamino] = useState<Ubicacion[]>([]);
  const [lista, setLista] = useState<Ubicacion[]>(provincias);
  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState<Ubicacion[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState<Ubicacion | 'nueva' | null>(null);
  const f = useEnvio();
  const pedido = useRef(0);
  const padre = camino.at(-1) ?? null;

  const ir = async (id: number | null) => {
    const n = ++pedido.current;
    setCargando(true);
    setError(null);
    try {
      const r = await api<{ ubicaciones: Ubicacion[]; camino: Ubicacion[] }>(`/api/v1/ubicaciones${id ? `?padre=${id}` : ''}`);
      if (n !== pedido.current) return;
      setLista(r.ubicaciones);
      setCamino(r.camino);
      setResultados(null);
      setQ('');
    } catch {
      if (n === pedido.current) setError('No pudimos cargar las ubicaciones. Probá de nuevo.');
    } finally {
      if (n === pedido.current) setCargando(false);
    }
  };

  // Búsqueda con una pausa corta para no pedir en cada tecla.
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return;
    const n = ++pedido.current;
    const espera = setTimeout(async () => {
      try {
        const r = await api<{ ubicaciones: Ubicacion[] }>(`/api/v1/ubicaciones?todas=1&q=${encodeURIComponent(t)}`);
        if (n === pedido.current) setResultados(r.ubicaciones);
      } catch {
        if (n === pedido.current) setError('No pudimos buscar. Probá de nuevo.');
      }
    }, 250);
    return () => clearTimeout(espera);
  }, [q]);

  const recargar = async (m: string) => {
    hecho(m);
    await ir(padre?.id ?? null);
  };
  const permitidos = padre ? HIJOS_PERMITIDOS[padre.tipo] : [];
  const mostrar = q.trim().length >= 2 ? (resultados ?? []) : lista;
  const u = editando === 'nueva' ? null : editando;

  return (
    <section className="card" aria-labelledby="tit-ubicaciones">
      <header>
        <div>
          <h2 id="tit-ubicaciones">Ubicaciones</h2>
          <p className="note">Provincias, partidos y localidades son los datos oficiales de Georef. Los barrios de cada zona (salvo los de CABA, que ya están) los cargás vos.</p>
        </div>
        {permitidos.length > 0 && !q && (
          <button type="button" className="btn sm dk" onClick={() => (f.limpiar(), setEditando('nueva'))}>
            + Agregar en {padre!.nombre}
          </button>
        )}
      </header>

      <div className="row" style={{ marginBottom: 12 }}>
        <label className="srch" style={{ flex: '1 1 320px', maxWidth: 480 }}>
          <span className="sr-only">Buscar ubicación</span>
          <input type="search" placeholder="Buscar: Palermo, Pilar, Rosario…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {!q && (
        <nav aria-label="Ubicación actual" className="crumb">
          <button type="button" className="btn sm" onClick={() => void ir(null)} disabled={!padre}>
            Argentina
          </button>
          {camino.map((c, i) => (
            <span key={c.id}>
              {' › '}
              {i === camino.length - 1 ? (
                <b aria-current="location">{c.nombre}</b>
              ) : (
                <button type="button" className="btn sm" onClick={() => void ir(c.id)}>
                  {c.nombre}
                </button>
              )}
            </span>
          ))}
        </nav>
      )}

      {error && <AvisoError>{error}</AvisoError>}
      <div className="tw" aria-busy={cargando}>
        <table>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Tipo</th>
              <th scope="col">Origen</th>
              <th scope="col">Estado</th>
              <th scope="col">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {mostrar.length === 0 && (
              <tr>
                <td colSpan={5} className="note">
                  {q.trim().length >= 2 ? (resultados ? 'No hay ubicaciones con ese nombre.' : 'Buscando…') : 'Todavía no hay ubicaciones acá.'}
                </td>
              </tr>
            )}
            {mostrar.map((x) => (
              <tr key={x.id}>
                <td>
                  <b className="persona">{x.nombre}</b>
                  {q && <div className="note">{x.ruta}</div>}
                </td>
                <td>{NOMBRE_TIPO_UBICACION[x.tipo]}</td>
                <td>{x.oficial ? <span className="chip">Georef</span> : <span className="chip">Propia</span>}</td>
                <td>
                  <Estado activo={x.activa} />
                </td>
                <td>
                  <div className="acciones fin">
                    {(x.hijos > 0 || HIJOS_PERMITIDOS[x.tipo].length > 0) && (
                      <button type="button" className="btn sm" onClick={() => void ir(x.id)}>
                        {x.hijos > 0 ? `Ver ${x.hijos}` : 'Abrir'}
                        <span className="sr-only"> dentro de {x.nombre}</span>
                      </button>
                    )}
                    {x.tipo !== 'provincia' && (
                      <button type="button" className="btn sm" onClick={() => (f.limpiar(), setEditando(x))}>
                        Editar<span className="sr-only"> {x.nombre}</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialogo abierto={editando !== null} titulo={u ? `Editar ${u.nombre}` : `Agregar en ${padre?.nombre ?? ''}`} onCerrar={() => setEditando(null)}>
        {editando !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const nombre = String(d.get('nombre') ?? '');
              void f.enviar(async () => {
                if (u) await patch(`/api/v1/ubicaciones/${u.id}`, { nombre, activa: marcado(d, 'activa') });
                else await post('/api/v1/ubicaciones', { padreId: padre!.id, tipo: String(d.get('tipo')), nombre });
                setEditando(null);
                await recargar(u ? `"${nombre}" guardada.` : `"${nombre}" agregada en ${padre!.nombre}.`);
              });
            }}
          >
            {!u && permitidos.length > 1 && (
              <Campo tipo="select" etiqueta="Tipo" nombre="tipo" defaultValue={permitidos.includes('barrio') ? 'barrio' : permitidos[0]} opciones={permitidos.map((t) => ({ valor: t, texto: NOMBRE_TIPO_UBICACION[t] }))} error={f.campos.tipo} />
            )}
            {!u && permitidos.length === 1 && <input type="hidden" name="tipo" value={permitidos[0]} />}
            <Campo etiqueta="Nombre" nombre="nombre" required maxLength={L.ubicacion} defaultValue={u?.nombre} autoComplete="off" error={f.campos.nombre} />
            {u?.oficial && <p className="note">Es un dato oficial de Georef: renombrarla solo cambia cómo se ve en este sistema.</p>}
            {u && <Casilla nombre="activa" etiqueta="Activa (se ofrece al cargar propiedades y en el buscador del portal)" inicial={u.activa} />}
            {!u && <p className="note">Toma la ubicación de {padre?.nombre} en el mapa; el punto exacto se ajusta más adelante.</p>}
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <Botones enviando={f.enviando} nuevo={!u} alCancelar={() => setEditando(null)} />
          </form>
        )}
      </Dialogo>
    </section>
  );
}

// ---------- Dólar MEP ----------

function Dolar({ vigente, ultimas, hecho }: { vigente: Cotizacion | null; ultimas: Cotizacion[]; hecho: Hecho }) {
  const act = useEnvio();
  const f = useEnvio();
  const quitar = useEnvio();
  const [clave, setClave] = useState(0);
  const hoy = enArgentina(new Date()).fecha;
  const fuente = (c: Cotizacion) => (c.automatico ? (NOMBRE_FUENTE[c.fuente] ?? c.fuente) : `Manual${c.cargadoPor ? ` (${c.cargadoPor})` : ''}`);

  return (
    <div className="g2">
      <section className="card" aria-labelledby="tit-dolar">
        <header>
          <div>
            <h2 id="tit-dolar">Dólar MEP</h2>
            <p className="note">Se actualiza solo los días hábiles después de las 18:30 (DolarAPI; si falla, ArgentinaDatos y CriptoYa). Se usa el valor de venta.</p>
          </div>
          <button
            type="button"
            className="btn sm dk"
            disabled={act.enviando}
            onClick={() =>
              void act.enviar(async () => {
                const r = await post<{ lectura: { tasa: number; fuente: string; fecha: string }; historico: number }>('/api/v1/cotizaciones/actualizar');
                hecho(`MEP actualizado: ${pesos(r.lectura.tasa)} (${NOMBRE_FUENTE[r.lectura.fuente]}, ${dia(r.lectura.fecha)})${r.historico ? `. Se cargó el histórico: ${r.historico.toLocaleString('es-AR')} días.` : '.'}`);
              })
            }
          >
            {act.enviando ? 'Consultando…' : 'Actualizar ahora'}
          </button>
        </header>
        {act.error && <AvisoError>{act.error}</AvisoError>}
        {vigente ? (
          <div className="kpi">
            <h3 className="note">Vigente hoy</h3>
            <p className="v">{pesos(vigente.tasa)}</p>
            <p className="sub note">
              {dia(vigente.fecha)} · {fuente(vigente)}
              {vigente.fecha < hoy && ' (último dato disponible)'}
            </p>
          </div>
        ) : (
          <div className="vacio">
            <p>Todavía no hay cotizaciones. Tocá “Actualizar ahora” o cargala a mano.</p>
          </div>
        )}

        {ultimas.length > 0 && (
        <div className="tw">
          <table>
            <caption className="sr-only">Últimas cotizaciones</caption>
            <thead>
              <tr>
                <th scope="col">Día</th>
                <th scope="col">Venta</th>
                <th scope="col">Fuente</th>
                <th scope="col">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ultimas.map((c) => (
                <tr key={c.id}>
                  <td>{dia(c.fecha)}</td>
                  <td>
                    <b className="persona">{pesos(c.tasa)}</b>
                  </td>
                  <td>{fuente(c)}</td>
                  <td>
                    {!c.automatico && (
                      <div className="acciones fin">
                        <button
                          type="button"
                          className="btn sm"
                          disabled={quitar.enviando}
                          onClick={() => {
                            if (!window.confirm(`¿Quitar la corrección manual del ${dia(c.fecha)}? Vuelve a regir la cotización automática de ese día.`)) return;
                            void quitar.enviar(async () => {
                              await borrar(`/api/v1/cotizaciones/manual?fecha=${c.fecha}`);
                              hecho(`Corrección del ${dia(c.fecha)} quitada.`);
                            });
                          }}
                        >
                          Quitar<span className="sr-only"> la corrección del {dia(c.fecha)}</span>
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        {quitar.error && <AvisoError>{quitar.error}</AvisoError>}
      </section>

      <section className="card" aria-labelledby="tit-manual">
        <header>
          <h2 id="tit-manual">Corrección manual</h2>
        </header>
        <p className="note">Para un día sin dato o con un valor que no corresponde. La cotización manual manda sobre la automática de ese día y queda registrada en la auditoría.</p>
        <form
          key={clave}
          style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            const fecha = String(d.get('fecha') ?? '');
            // Acepta "1.659,40" o "1659.40".
            const texto = String(d.get('tasa') ?? '').trim();
            const tasa = Number(texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto);
            void f.enviar(async () => {
              await post('/api/v1/cotizaciones/manual', { fecha, tasa });
              setClave((k) => k + 1);
              hecho(`MEP del ${dia(fecha)} cargado a mano: ${pesos(tasa)}.`);
            });
          }}
        >
          <Campo tipo="date" etiqueta="Día" nombre="fecha" required max={hoy} defaultValue={hoy} error={f.campos.fecha} />
          <Campo etiqueta="Venta (pesos por dólar)" nombre="tasa" required inputMode="decimal" autoComplete="off" placeholder="1.659,40" error={f.campos.tasa} />
          {f.error && <AvisoError>{f.error}</AvisoError>}
          <div className="acciones">
            <button type="submit" className="btn p" disabled={f.enviando}>
              {f.enviando ? 'Guardando…' : 'Guardar corrección'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
