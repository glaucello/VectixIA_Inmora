'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { movimientosPosibles, NOMBRE_ESTADO_LLAVE, NOMBRE_MOVIMIENTO, type Llave, type MovimientoLlave } from '@/dominio/medios';
import { borrar, post } from '@/lib/api';
import { CHIP_LLAVE, fechaHora } from './llaves-comun';

/** "2026-12-07T18:00" (hora local del navegador) → ISO con zona. */
const aIso = (local: string) => (local ? new Date(local).toISOString() : null);
/** Mañana a las 18 h, para precargar la devolución prevista. */
function manianaLocal(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(18, 0, 0, 0);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const TEXTO_BOTON: Record<MovimientoLlave, string> = {
  retiro: 'Registrar retiro',
  devolucion: 'Volvió a la oficina',
  entrega_propietario: 'Entregada al propietario',
  extravio: 'Marcar extraviada',
};

/** Llaveros de la ficha: estado, quién la tiene, movimientos y alta. */
export function LlavesPropiedad({ propiedadId, llaves, puedeGestionar, equipo }: { propiedadId: number; llaves: Llave[]; puedeGestionar: boolean; equipo: { id: number; nombre: string }[] }) {
  const router = useRouter();
  const f = useEnvio();
  const [alta, setAlta] = useState(false);
  const [mov, setMov] = useState<{ llave: Llave; tipo: MovimientoLlave } | null>(null);
  const [historial, setHistorial] = useState<number | null>(null);
  const [quien, setQuien] = useState<'equipo' | 'tercero'>('equipo');

  const cerrar = () => (setAlta(false), setMov(null));
  const refrescar = () => (cerrar(), router.refresh());

  return (
    <section className="card stk" aria-labelledby="h-llaves" id="llaves">
      <div className="bar" style={{ margin: 0 }}>
        <h2 id="h-llaves">Llaves</h2>
        {puedeGestionar && (
          <button type="button" className="btn sm" onClick={() => (f.limpiar(), setAlta(true))}>
            + Llavero
          </button>
        )}
      </div>
      {llaves.length === 0 && <p className="note">Sin llaves registradas en la oficina.</p>}
      {f.error && !alta && !mov && <AvisoError>{f.error}</AvisoError>}
      <ul className="llaves">
        {llaves.map((l) => (
          <li key={l.id}>
            <div className="llave-cab">
              <b>Llavero {l.codigo}</b>
              <EstadoChip tipo={l.vencida ? 'atencion' : CHIP_LLAVE[l.estado]}>{l.vencida ? 'Vencida' : NOMBRE_ESTADO_LLAVE[l.estado]}</EstadoChip>
            </div>
            {l.descripcion && <div className="note">{l.descripcion}</div>}
            {l.estado === 'retirada' && (
              <div className="note">
                La tiene <b>{l.quien ?? 'alguien sin registrar'}</b>
                {l.desde && ` desde el ${fechaHora(l.desde)}`}
                {l.devolucionPrevista && ` · vuelve el ${fechaHora(l.devolucionPrevista)}`}
              </div>
            )}
            {l.estado !== 'retirada' && l.estado !== 'en_oficina' && l.desde && <div className="note">Desde el {fechaHora(l.desde)}</div>}
            {puedeGestionar && (
              <div className="acciones" role="group" aria-label={`Movimientos del llavero ${l.codigo}`}>
                {movimientosPosibles(l.estado).map((t) => (
                  <button key={t} type="button" className={t === 'retiro' || (t === 'devolucion' && l.estado === 'retirada') ? 'btn sm dk' : 'btn sm'} onClick={() => (f.limpiar(), setQuien('equipo'), setMov({ llave: l, tipo: t }))}>
                    {TEXTO_BOTON[t]}
                  </button>
                ))}
                {l.movimientos.length === 0 && (
                  <button
                    type="button"
                    className="btn sm"
                    disabled={f.enviando}
                    onClick={() =>
                      f.enviar(async () => {
                        await borrar(`/api/v1/llaves/${l.id}`);
                        router.refresh();
                      })
                    }
                  >
                    Quitar (cargado por error)
                  </button>
                )}
              </div>
            )}
            {l.movimientos.length > 0 && (
              <button type="button" className="enlace" aria-expanded={historial === l.id} onClick={() => setHistorial(historial === l.id ? null : l.id)}>
                {historial === l.id ? 'Ocultar movimientos' : `Ver movimientos (${l.movimientos.length})`}
              </button>
            )}
            {historial === l.id && (
              <ol className="historial-prop">
                {l.movimientos.map((m) => (
                  <li key={m.id}>
                    <b>{NOMBRE_MOVIMIENTO[m.tipo]}</b>
                    {(m.usuario ?? m.tercero) && ` · ${m.usuario ?? m.tercero}`}
                    {m.devolucionPrevista && <div>Vuelve el {fechaHora(m.devolucionPrevista)}</div>}
                    {m.comentario && <div>“{m.comentario}”</div>}
                    <div className="note">
                      {fechaHora(m.fecha)}
                      {m.registradoPor && ` · registró ${m.registradoPor}`}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ul>

      <Dialogo abierto={alta} titulo="Nuevo llavero" onCerrar={cerrar}>
        {alta && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void f.enviar(async () => {
                await post(`/api/v1/propiedades/${propiedadId}/llaves`, { codigo: String(d.get('codigo') ?? ''), descripcion: String(d.get('descripcion') ?? '') || null });
                refrescar();
              });
            }}
          >
            <Campo etiqueta="Número de llavero" nombre="codigo" required maxLength={20} autoComplete="off" error={f.campos.codigo} ayuda="El que figura en el tablero o la etiqueta. No se repite en la sucursal." />
            <Campo etiqueta="Descripción (opcional)" nombre="descripcion" maxLength={200} placeholder="Ej.: 2 llaves de puerta + control del portón" error={f.campos.descripcion} />
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={cerrar}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : 'Agregar llavero'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>

      <Dialogo abierto={mov !== null} titulo={mov ? `${NOMBRE_MOVIMIENTO[mov.tipo]} · llavero ${mov.llave.codigo}` : ''} onCerrar={cerrar}>
        {mov && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const usuario = Number(d.get('usuarioId')) || null;
              const tercero = String(d.get('tercero') ?? '').trim() || null;
              void f.enviar(async () => {
                await post(`/api/v1/llaves/${mov.llave.id}/movimientos`, {
                  tipo: mov.tipo,
                  usuarioId: quien === 'equipo' ? usuario : null,
                  tercero: quien === 'tercero' ? tercero : null,
                  devolucionPrevista: mov.tipo === 'retiro' ? aIso(String(d.get('devolucionPrevista') ?? '')) : null,
                  comentario: String(d.get('comentario') ?? '').trim() || null,
                });
                refrescar();
              });
            }}
          >
            {(mov.tipo === 'retiro' || mov.tipo === 'devolucion') && (
              <>
                <fieldset className="opciones-quien">
                  <legend>{mov.tipo === 'retiro' ? '¿Quién la retira?' : '¿Quién la trae? (opcional)'}</legend>
                  <label className="check">
                    <input type="radio" name="quien" checked={quien === 'equipo'} onChange={() => setQuien('equipo')} /> Alguien del equipo
                  </label>
                  <label className="check">
                    <input type="radio" name="quien" checked={quien === 'tercero'} onChange={() => setQuien('tercero')} /> Otra persona (colega, propietario, técnico)
                  </label>
                </fieldset>
                {quien === 'equipo' ? (
                  <Campo
                    tipo="select"
                    etiqueta="Persona del equipo"
                    nombre="usuarioId"
                    required={mov.tipo === 'retiro'}
                    defaultValue=""
                    opciones={[{ valor: '', texto: mov.tipo === 'retiro' ? 'Elegí quién' : 'Sin indicar' }, ...equipo.map((a) => ({ valor: String(a.id), texto: a.nombre }))]}
                    error={f.campos.usuarioId}
                  />
                ) : (
                  <Campo etiqueta="Nombre y de dónde es" nombre="tercero" required={mov.tipo === 'retiro'} maxLength={120} placeholder="Ej.: Juan Pérez, inmobiliaria Sur" error={f.campos.tercero} />
                )}
              </>
            )}
            {mov.tipo === 'retiro' && (
              <Campo tipo="datetime-local" etiqueta="Devolución prevista" nombre="devolucionPrevista" defaultValue={manianaLocal()} ayuda="Si no vuelve a esa hora, se avisa a quien la tiene y a quien registra el retiro." error={f.campos.devolucionPrevista} />
            )}
            {mov.tipo === 'entrega_propietario' && <p className="note">La llave deja de estar a cargo de la inmobiliaria. Si vuelve a traerla, registrá “Volvió a la oficina”.</p>}
            {mov.tipo === 'extravio' && <p className="note">Queda marcada como extraviada. Si aparece, registrá “Volvió a la oficina”.</p>}
            <Campo tipo="area" etiqueta="Comentario (opcional)" nombre="comentario" maxLength={300} rows={2} error={f.campos.comentario} />
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={cerrar}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : 'Confirmar'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>
    </section>
  );
}

