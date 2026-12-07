'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { COLUMNAS, NOMBRE_ESTADO_IMPORTACION, type EstadoFila, type FilaImportacion, type Importacion } from '@/dominio/importacion';
import { post, subirArchivo } from '@/lib/api';
import { EstadoChip, type TipoEstado } from '../EstadoChip';
import { AvisoError, useEnvio } from '../ui/Formulario';

interface Props {
  historial: Importacion[];
  actual: { importacion: Importacion; filas: FilaImportacion[] } | null;
  puedePublicar: boolean;
}

const fecha = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const n = (x: number) => x.toLocaleString('es-AR');

const CHIP_FILA: Record<EstadoFila, [TipoEstado, string]> = {
  ok: ['en-curso', 'Lista'],
  advertencia: ['atencion', 'Revisar'],
  error: ['negativo', 'Con error'],
  importada: ['positivo', 'Importada'],
  omitida: ['pendiente', 'Omitida'],
};

const CHIP_IMPORTACION: Record<Importacion['estado'], TipoEstado> = {
  validando: 'pendiente',
  con_errores: 'negativo',
  lista: 'en-curso',
  importando: 'atencion',
  terminada: 'positivo',
  cancelada: 'pendiente',
};

type Filtro = 'todas' | 'error' | 'advertencia';

export function Importador({ historial, actual, puedePublicar }: Props) {
  const router = useRouter();
  const subida = useEnvio();
  const accion = useEnvio();
  const archivo = useRef<HTMLInputElement>(null);
  const [nombre, setNombre] = useState<string | null>(null);
  const [incluir, setIncluir] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('todas');

  const revisar = (e: React.FormEvent) => {
    e.preventDefault();
    const f = archivo.current?.files?.[0];
    if (!f) return;
    void subida.enviar(async () => {
      const datos = new FormData();
      datos.set('archivo', f);
      const r = await subirArchivo<Importacion>('/api/v1/importaciones', datos);
      if (archivo.current) archivo.current.value = '';
      setNombre(null);
      setIncluir(false);
      setFiltro('todas');
      router.push(`/propiedades/importar?id=${r.id}`);
    });
  };

  const confirmar = () =>
    accion.enviar(async () => {
      await post(`/api/v1/importaciones/${actual!.importacion.id}/confirmar`, { incluirAdvertencias: incluir });
      router.refresh();
    });
  const cancelar = () =>
    accion.enviar(async () => {
      await post(`/api/v1/importaciones/${actual!.importacion.id}/cancelar`);
      router.push('/propiedades/importar');
    });

  return (
    <div className="stk">
      <section className="card stk" aria-labelledby="subir-t">
        <h2 id="subir-t">Subir planilla</h2>
        <p className="note">
          La primera fila tiene que ser el encabezado. Son obligatorias <b>Tipo</b>, <b>Ubicación</b> y al menos un precio (o “consultar”). Hasta 2.000 filas y
          10 MB.{' '}
          <a href="/api/v1/importaciones/plantilla" download>
            Descargar la plantilla
          </a>
          .
        </p>
        <form className="row" onSubmit={revisar} style={{ alignItems: 'flex-end' }}>
          <label className="sl" style={{ flex: '1 1 280px' }}>
            Archivo (.xlsx o .csv)
            <input
              ref={archivo}
              type="file"
              name="archivo"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => setNombre(e.target.files?.[0]?.name ?? null)}
              required
            />
          </label>
          <button type="submit" className="btn p" disabled={!nombre || subida.enviando}>
            {subida.enviando ? 'Revisando…' : 'Revisar archivo'}
          </button>
        </form>
        {subida.error && <AvisoError>{subida.error}</AvisoError>}
        <details>
          <summary>Columnas que se reconocen</summary>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th scope="col">Columna</th>
                  <th scope="col">Cómo completarla</th>
                  <th scope="col">Ejemplo</th>
                </tr>
              </thead>
              <tbody>
                {COLUMNAS.map((c) => (
                  <tr key={c.clave}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <b>{c.titulo}</b>
                      {c.obligatoria && <span className="note"> (obligatoria)</span>}
                    </td>
                    <td className="note">
                      {c.ayuda}
                      {c.alias?.length ? ` También: ${c.alias.join(', ')}.` : ''}
                    </td>
                    <td>{c.ejemplo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      {actual && (
        <Vista
          actual={actual}
          filtro={filtro}
          setFiltro={setFiltro}
          incluir={incluir}
          setIncluir={setIncluir}
          puedePublicar={puedePublicar}
          enviando={accion.enviando}
          error={accion.error}
          confirmar={confirmar}
          cancelar={cancelar}
        />
      )}

      <section className="card" aria-labelledby="hist-t">
        <h2 id="hist-t">Importaciones anteriores</h2>
        {historial.length === 0 ? (
          <p className="vacio-lista note">Todavía no se importó ninguna planilla.</p>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th scope="col">Archivo</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Filas</th>
                  <th scope="col">Importadas</th>
                  <th scope="col">Quién</th>
                  <th scope="col">Cuándo</th>
                </tr>
              </thead>
              <tbody>
                {historial.map((h) => (
                  <tr key={h.id} aria-current={actual?.importacion.id === h.id ? 'true' : undefined}>
                    <td>
                      <Link href={`/propiedades/importar?id=${h.id}`} className="persona">
                        {h.archivo}
                      </Link>
                    </td>
                    <td>
                      <EstadoChip tipo={CHIP_IMPORTACION[h.estado]}>{NOMBRE_ESTADO_IMPORTACION[h.estado]}</EstadoChip>
                    </td>
                    <td>{n(h.total)}</td>
                    <td>{h.estado === 'terminada' ? n(h.importadas) : <span className="note">—</span>}</td>
                    <td>{h.creadoPor ?? <span className="note">—</span>}</td>
                    <td className="note">{fecha(h.creadoEn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Vista(p: {
  actual: NonNullable<Props['actual']>;
  filtro: Filtro;
  setFiltro: (f: Filtro) => void;
  incluir: boolean;
  setIncluir: (v: boolean) => void;
  puedePublicar: boolean;
  enviando: boolean;
  error: string | null;
  confirmar: () => void;
  cancelar: () => void;
}) {
  const { importacion: imp, filas } = p.actual;
  const errores = filas.filter((f) => f.estado === 'error').length;
  const advertencias = filas.filter((f) => f.estado === 'advertencia').length;
  const listas = filas.filter((f) => f.estado === 'ok').length;
  const aCrear = listas + (p.incluir ? advertencias : 0);
  const visibles = filas.filter((f) => p.filtro === 'todas' || f.estado === p.filtro);
  const terminada = imp.estado === 'terminada';
  const abierta = imp.estado === 'lista' || imp.estado === 'con_errores';
  const filtros: [Filtro, string][] = [
    ['todas', `Todas (${n(filas.length)})`],
    ['error', `Con error (${n(errores)})`],
    ['advertencia', `Para revisar (${n(advertencias)})`],
  ];

  return (
    <section className="card stk" aria-labelledby="vista-t">
      <div className="bar" style={{ margin: 0 }}>
        <div>
          <h2 id="vista-t">
            {terminada ? 'Resultado' : 'Revisión'}: {imp.archivo}
          </h2>
          <p className="note">
            {n(imp.total)} filas · subida por {imp.creadoPor ?? '—'} el {fecha(imp.creadoEn)}
          </p>
        </div>
        <EstadoChip tipo={CHIP_IMPORTACION[imp.estado]}>{NOMBRE_ESTADO_IMPORTACION[imp.estado]}</EstadoChip>
      </div>

      {terminada && (
        <p className="aviso-ok" role="status">
          Se {imp.importadas === 1 ? 'creó 1 propiedad' : `crearon ${n(imp.importadas)} propiedades`}. Quedan como borrador (salvo las marcadas “activa”):
          sumales fotos desde la ficha.
        </p>
      )}
      {imp.estado === 'cancelada' && <p className="note">Esta revisión se descartó; no se importó nada.</p>}

      <div className="kpis">
        <div className="kpi card">
          <h3 className="note">Listas para importar</h3>
          <p className="v">{n(listas)}</p>
        </div>
        <div className="kpi card">
          <h3 className="note">Para revisar</h3>
          <p className="v">{n(advertencias)}</p>
          <p className="sub note">Se importan solo si las incluís.</p>
        </div>
        <div className="kpi card">
          <h3 className="note">Con error</h3>
          <p className="v">{n(errores)}</p>
          <p className="sub note">No se importan: corregilas y subí el archivo de nuevo.</p>
        </div>
        <div className="kpi card">
          <h3 className="note">Importadas</h3>
          <p className="v">{n(imp.importadas)}</p>
        </div>
      </div>

      {abierta && (
        <div className="stk">
          {advertencias > 0 && (
            <label className="check">
              <input type="checkbox" checked={p.incluir} onChange={(e) => p.setIncluir(e.target.checked)} />
              {advertencias === 1 ? 'Incluir también la fila para revisar' : `Incluir también las ${n(advertencias)} filas para revisar`} (posibles repetidas o
              características desconocidas)
            </label>
          )}
          {!p.puedePublicar && <p className="note">Todas se crean como borrador: publicarlas pide un permiso que no tenés.</p>}
          {p.error && <AvisoError>{p.error}</AvisoError>}
          <div className="acciones">
            <button type="button" className="btn p" onClick={p.confirmar} disabled={p.enviando || aCrear === 0}>
              {p.enviando ? 'Importando…' : `Importar ${n(aCrear)} ${aCrear === 1 ? 'propiedad' : 'propiedades'}`}
            </button>
            <button type="button" className="btn" onClick={p.cancelar} disabled={p.enviando}>
              Descartar
            </button>
          </div>
        </div>
      )}

      <div className="tabs" role="group" aria-label="Filtrar filas">
        {filtros.map(([f, t]) => (
          <button key={f} type="button" className={p.filtro === f ? 'on' : undefined} aria-pressed={p.filtro === f} onClick={() => p.setFiltro(f)}>
            {t}
          </button>
        ))}
      </div>

      {visibles.length === 0 ? (
        <p className="vacio-lista note">No hay filas en este filtro.</p>
      ) : (
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th scope="col">Fila</th>
                <th scope="col">Propiedad</th>
                <th scope="col">Estado</th>
                <th scope="col">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {visibles.slice(0, 500).map((f) => (
                <tr key={f.fila}>
                  <td>{f.fila}</td>
                  <td>
                    {f.propiedadId ? (
                      <Link href={`/propiedades/${f.propiedadId}`} className="persona">
                        <b>{f.codigo}</b> · {f.resumen}
                      </Link>
                    ) : (
                      f.resumen || <span className="note">Fila vacía</span>
                    )}
                  </td>
                  <td>
                    <EstadoChip tipo={CHIP_FILA[f.estado][0]}>{CHIP_FILA[f.estado][1]}</EstadoChip>
                  </td>
                  <td>
                    {f.errores.length + f.advertencias.length === 0 ? (
                      <span className="note">—</span>
                    ) : (
                      <ul className="lista-fila">
                        {f.errores.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                        {f.advertencias.map((x) => (
                          <li key={x} className="note">
                            {x}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibles.length > 500 && <p className="note">Se muestran las primeras 500 filas de {n(visibles.length)}.</p>}
        </div>
      )}
    </section>
  );
}
