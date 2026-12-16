'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { ESTADOS_PROPIEDAD, LARGOS_PROPIEDAD as L, NOMBRE_ESTADO, NOMBRE_OPERACION, precioTexto, type EstadoPropiedad as Estado, type FilaPropiedad } from '@/dominio/propiedades';
import { post } from '@/lib/api';
import { EstadoPropiedad } from './EstadoPropiedad';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

interface Resultado {
  hechas: number;
  errores: { id: number; codigo: string; mensaje: string }[];
}

/** Tabla del listado. Con permiso de edición, se eligen varias filas para cambiarles el estado o el responsable de una vez. */
export function TablaPropiedades(p: { filas: FilaPropiedad[]; masivo: { agentes: { id: number; nombre: string }[]; motivosBaja: { id: number; nombre: string }[]; puedePublicar: boolean; puedeBaja: boolean } | null }) {
  const router = useRouter();
  const f = useEnvio();
  const [elegidas, setElegidas] = useState<Set<number>>(new Set());
  const [accion, setAccion] = useState<'estado' | 'responsable' | null>(null);
  const [destino, setDestino] = useState<Estado | ''>('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const visibles = p.filas.map((x) => x.id);
  const todas = visibles.length > 0 && visibles.every((id) => elegidas.has(id));
  const cambiar = (id: number) =>
    setElegidas((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const estados = ESTADOS_PROPIEDAD.filter((e) => (e === 'baja' ? p.masivo?.puedeBaja : e === 'activa' ? p.masivo?.puedePublicar : true));
  const cerrar = () => (setAccion(null), setDestino(''), f.limpiar());

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const cambio =
      accion === 'estado'
        ? { accion, estado: destino, motivoId: Number(d.get('motivoId')) || null, comentario: String(d.get('comentario') ?? '').trim() || null }
        : { accion, responsableId: Number(d.get('responsableId')) || null };
    void f.enviar(async () => {
      if (accion === 'estado' && !destino) throw new Error('Elegí el estado nuevo.');
      const r = await post<Resultado>('/api/v1/propiedades/masivo', { ids: [...elegidas], cambio });
      setResultado(r);
      setElegidas(new Set(r.errores.map((e) => e.id)));
      cerrar();
      router.refresh();
    });
  };

  return (
    <>
      {resultado && (
        <div className={resultado.errores.length ? 'aviso' : 'aviso-ok'} role="status">
          <div>
            {resultado.hechas > 0 ? `Listo: ${resultado.hechas} ${resultado.hechas === 1 ? 'propiedad cambiada' : 'propiedades cambiadas'}.` : 'No se cambió ninguna propiedad.'}
            {resultado.errores.length > 0 && (
              <>
                {' '}
                {resultado.errores.length === 1 ? 'Esta no se pudo cambiar (quedó elegida):' : `Estas ${resultado.errores.length} no se pudieron cambiar (quedaron elegidas):`}
                <ul>
                  {resultado.errores.map((e) => (
                    <li key={e.id}>
                      <b>{e.codigo}</b>: {e.mensaje}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <button type="button" className="linkbtn" onClick={() => setResultado(null)}>
            Cerrar
          </button>
        </div>
      )}

      {p.masivo && elegidas.size > 0 && (
        <div className="barra-masiva" role="region" aria-label="Acciones sobre las propiedades elegidas">
          <b>
            {elegidas.size} {elegidas.size === 1 ? 'elegida' : 'elegidas'}
          </b>
          <button type="button" className="btn sm dk" onClick={() => (f.limpiar(), setAccion('estado'))}>
            Cambiar estado
          </button>
          <button type="button" className="btn sm" onClick={() => (f.limpiar(), setAccion('responsable'))}>
            Asignar responsable
          </button>
          <button type="button" className="linkbtn" onClick={() => setElegidas(new Set())}>
            Quitar la selección
          </button>
        </div>
      )}

      <div className="tw">
        <table>
          <thead>
            <tr>
              {p.masivo && (
                <th scope="col" className="col-check">
                  <input type="checkbox" checked={todas} onChange={() => setElegidas(todas ? new Set() : new Set(visibles))} aria-label="Elegir todas las propiedades de esta página" />
                </th>
              )}
              <th scope="col">Propiedad</th>
              <th scope="col">Operación y precio</th>
              <th scope="col">Estado</th>
              <th scope="col">Captador</th>
              <th scope="col">Actualizada</th>
            </tr>
          </thead>
          <tbody>
            {p.filas.map((x) => (
              <tr key={x.id} className={elegidas.has(x.id) ? 'fila-elegida' : undefined}>
                {p.masivo && (
                  <td className="col-check">
                    <input type="checkbox" checked={elegidas.has(x.id)} onChange={() => cambiar(x.id)} aria-label={`Elegir ${x.codigo}`} />
                  </td>
                )}
                <td>
                  <Link href={`/propiedades/${x.id}`} className="persona">
                    <b>{x.codigo}</b> · {x.titulo}
                  </Link>
                  <div className="note">{[x.direccion, x.ubicacion].filter(Boolean).join(' · ')}</div>
                </td>
                <td>
                  {x.operaciones.map((o) => (
                    <div key={o.operacion}>
                      <span className="note">{NOMBRE_OPERACION[o.operacion]}:</span> <b style={{ whiteSpace: 'nowrap' }}>{precioTexto(o)}</b>
                    </div>
                  ))}
                </td>
                <td>
                  <EstadoPropiedad estado={x.estado} />
                </td>
                <td>{x.captador ?? <span className="note">Sin captador</span>}</td>
                <td className="note">{fecha(x.actualizadoEn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {p.masivo && (
        <Dialogo abierto={accion !== null} titulo={accion === 'estado' ? `Cambiar el estado de ${elegidas.size}` : `Asignar responsable a ${elegidas.size}`} onCerrar={cerrar}>
          <form onSubmit={enviar} noValidate className="stk">
            {accion === 'estado' ? (
              <>
                <Campo
                  tipo="select"
                  etiqueta="Estado nuevo"
                  nombre="estado"
                  required
                  autoFocus
                  value={destino}
                  onChange={(e) => setDestino(e.target.value as Estado)}
                  opciones={[{ valor: '', texto: 'Elegí un estado' }, ...estados.map((e) => ({ valor: e, texto: NOMBRE_ESTADO[e] }))]}
                />
                {destino === 'baja' && (
                  <Campo tipo="select" etiqueta="Motivo de la baja" nombre="motivoId" required defaultValue="" opciones={[{ valor: '', texto: 'Elegí un motivo' }, ...p.masivo.motivosBaja.map((m) => ({ valor: String(m.id), texto: m.nombre }))]} />
                )}
                <Campo tipo="area" etiqueta="Comentario (opcional)" nombre="comentario" maxLength={L.comentario} rows={2} />
                <p className="note">Cada propiedad sigue su ciclo de estados: las que no pueden pasar a ese estado se informan y quedan como estaban.</p>
              </>
            ) : (
              <Campo
                tipo="select"
                etiqueta="Responsable"
                nombre="responsableId"
                autoFocus
                defaultValue=""
                opciones={[{ valor: '', texto: 'Sin responsable (la atiende el captador)' }, ...p.masivo.agentes.map((a) => ({ valor: String(a.id), texto: a.nombre }))]}
              />
            )}
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={cerrar}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Aplicando…' : 'Aplicar'}
              </button>
            </div>
          </form>
        </Dialogo>
      )}
    </>
  );
}
