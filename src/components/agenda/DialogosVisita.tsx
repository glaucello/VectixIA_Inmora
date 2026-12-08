'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import {
  admiteResultado,
  cuandoLargo,
  DURACIONES_VISITA,
  estaActiva,
  fechaAr,
  horaAr,
  NIVELES_INTERES,
  NOMBRE_INTERES,
  sumarDias,
  type Visita,
} from '@/dominio/agenda';
import { numeroWhatsapp, claveTelefono } from '@/dominio/telefono';
import { patch, post } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';
import { BuscadorOpcion, type Opcion } from './BuscadorOpcion';
import { ChipVisita } from './ChipVisita';

const urlPersonas = (q: string) => `/api/v1/personas?q=${encodeURIComponent(q)}`;
const urlPropiedades = (q: string) => `/api/v1/visitas/propiedades?q=${encodeURIComponent(q)}`;
const personaAOpcion = (x: Record<string, unknown>): Opcion => ({ id: Number(x.id), titulo: String(x.nombre), detalle: String(x.detalle ?? '') });

const opcionesDuracion = DURACIONES_VISITA.map((m) => ({ valor: String(m), texto: m < 60 ? `${m} minutos` : m === 60 ? '1 hora' : `${m / 60} horas`.replace('.5', ' y media') }));

/** Agendar una visita (desde la agenda o la ficha 360) o reprogramar una que ya existe. */
export function DialogoVisita({
  abierto,
  onCerrar,
  persona,
  oportunidadId,
  propiedad,
  visita,
  equipo,
  usuarioId,
  paraOtros,
  duracionMin,
  fechaInicial,
}: {
  abierto: boolean;
  onCerrar: () => void;
  /** Persona fija (desde su ficha). Sin ella se busca. */
  persona?: Opcion | null;
  oportunidadId?: number | null;
  /** Propiedad sugerida (la que consultó). */
  propiedad?: Opcion | null;
  /** Para reprogramar. */
  visita?: Visita | null;
  equipo: { id: number; nombre: string }[];
  usuarioId: number;
  paraOtros: boolean;
  duracionMin: number;
  fechaInicial?: string;
}) {
  const router = useRouter();
  const f = useEnvio();
  const [quien, setQuien] = useState<Opcion | null>(persona ?? null);
  const [que, setQue] = useState<Opcion | null>(propiedad ?? null);
  const reprogramar = !!visita;
  const cerrar = () => (f.limpiar(), onCerrar());
  const manana = sumarDias(fechaAr(new Date()), 1);
  const duracionActual = visita ? Math.round((new Date(visita.fin).getTime() - new Date(visita.inicio).getTime()) / 60_000) : duracionMin;
  const duraciones = opcionesDuracion.some((o) => o.valor === String(duracionActual)) ? opcionesDuracion : [{ valor: String(duracionActual), texto: `${duracionActual} minutos` }, ...opcionesDuracion];

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim();
    const agente = s('agenteId');
    const franja = { fecha: s('fecha'), hora: s('hora'), duracionMin: Number(s('duracionMin')) };
    void f.enviar(async () => {
      if (reprogramar) {
        await patch(`/api/v1/visitas/${visita.id}`, { accion: 'reprogramar', ...franja, agenteId: agente ? Number(agente) : null, avisar: d.get('avisar') === 'on' });
      } else {
        if (!quien || !que) return;
        await post('/api/v1/visitas', {
          personaId: quien.id,
          oportunidadId: oportunidadId ?? null,
          propiedadId: que.id,
          agenteId: agente ? Number(agente) : null,
          ...franja,
          confirmada: d.get('confirmada') === 'on',
          avisar: d.get('avisar') === 'on',
          nota: s('nota') || null,
        });
      }
      cerrar();
      router.refresh();
    });
  };

  const faltaElegir = !reprogramar && (!quien || !que);
  return (
    <Dialogo abierto={abierto} titulo={reprogramar ? 'Reprogramar visita' : 'Agendar visita'} onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        {reprogramar ? (
          <p className="note">
            {visita.persona.nombre} · {visita.propiedad.codigo} · ahora el {cuandoLargo(new Date(visita.inicio))}
          </p>
        ) : (
          <>
            {persona ? (
              <p className="note">
                Con <b>{persona.titulo}</b>
              </p>
            ) : (
              <BuscadorOpcion etiqueta="Persona" url={urlPersonas} clave="personas" aOpcion={personaAOpcion} inicial={null} onCambio={setQuien} error={f.campos.personaId} placeholder="Nombre, correo o teléfono" autoFocus />
            )}
            <BuscadorOpcion etiqueta="Propiedad" url={urlPropiedades} clave="opciones" inicial={propiedad ?? null} onCambio={setQue} error={f.campos.propiedadId} placeholder="Código, calle o barrio" autoFocus={!!persona && !propiedad} />
          </>
        )}
        <div className="f3">
          <Campo etiqueta="Día" nombre="fecha" tipo="date" required defaultValue={visita ? fechaAr(new Date(visita.inicio)) : (fechaInicial ?? manana)} min={fechaAr(new Date())} error={f.campos.fecha} />
          <Campo etiqueta="Hora" nombre="hora" tipo="time" step={300} required defaultValue={visita ? horaAr(new Date(visita.inicio)) : '10:00'} error={f.campos.hora} />
          <Campo etiqueta="Duración" nombre="duracionMin" tipo="select" defaultValue={String(duracionActual)} opciones={duraciones} error={f.campos.duracionMin} />
        </div>
        {paraOtros && equipo.length > 0 && (
          <Campo
            etiqueta="Quién la hace"
            nombre="agenteId"
            tipo="select"
            defaultValue={String(visita?.agente.id ?? usuarioId)}
            opciones={equipo.map((e) => ({ valor: String(e.id), texto: e.id === usuarioId ? `${e.nombre} (vos)` : e.nombre }))}
            error={f.campos.agenteId}
          />
        )}
        {!reprogramar && <Campo etiqueta="Nota interna" nombre="nota" tipo="area" rows={2} maxLength={1000} error={f.campos.nota} ayuda="Solo la ve el equipo." />}
        <div className="checks">
          {!reprogramar && (
            <label className="chk">
              <input type="checkbox" name="confirmada" /> Ya la confirmó (por teléfono o en persona)
            </label>
          )}
          <label className="chk">
            <input type="checkbox" name="avisar" defaultChecked /> {reprogramar ? 'Avisarle el cambio por correo' : 'Mandarle el correo para confirmar (si tiene correo)'}
          </label>
        </div>
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando || faltaElegir}>
            {f.enviando ? 'Guardando…' : reprogramar ? 'Reprogramar' : 'Agendar'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** Detalle de una visita con sus acciones: confirmar, reprogramar, cancelar y cargar la devolución. */
export function DetalleVisita({
  visita: v,
  onCerrar,
  onReprogramar,
  motivos,
  ahora,
}: {
  visita: Visita;
  onCerrar: () => void;
  onReprogramar: () => void;
  motivos: { id: number; nombre: string }[];
  ahora: Date;
}) {
  const router = useRouter();
  const f = useEnvio();
  const [modo, setModo] = useState<'ver' | 'cancelar' | 'resultado'>('ver');
  const [estado, setEstado] = useState<'realizada' | 'ausente'>('realizada');
  const activa = estaActiva(v);
  const conResultado = admiteResultado(v, ahora);
  const wa = numeroWhatsapp(claveTelefono(v.persona.telefono));

  const accion = (cuerpo: Record<string, unknown>) =>
    f.enviar(async () => {
      await patch(`/api/v1/visitas/${v.id}`, cuerpo);
      onCerrar();
      router.refresh();
    });

  const enviarCancelar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    void accion({ accion: 'cancelar', motivoId: Number(d.get('motivoId')), nota: String(d.get('nota') ?? '').trim() || null, avisar: d.get('avisar') === 'on' });
  };
  const enviarResultado = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    void accion({ accion: 'resultado', estado, interes: estado === 'realizada' && d.get('interes') ? Number(d.get('interes')) : null, notaInterna: s('notaInterna'), devolucion: estado === 'realizada' ? s('devolucion') : null });
  };

  return (
    <Dialogo abierto titulo={`Visita a ${v.propiedad.codigo}`} onCerrar={onCerrar}>
      <div className="dlg-cuerpo">
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="row">
          <ChipVisita v={v} ahora={ahora} />
          <span className="note">{cuandoLargo(new Date(v.inicio))} a {horaAr(new Date(v.fin))}</span>
        </div>
        <dl className="dl">
          <dt>Persona</dt>
          <dd>
            <a className="ln2" href={`/personas/${v.persona.id}`}>
              {v.persona.nombre}
            </a>
            {v.persona.telefono && <div className="note">{v.persona.telefono}</div>}
          </dd>
          <dt>Propiedad</dt>
          <dd>
            <a className="ln2" href={`/propiedades/${v.propiedad.id}`}>
              {v.propiedad.codigo}
            </a>
            {v.propiedad.titulo ? ` · ${v.propiedad.titulo}` : ''}
            <div className="note">{[v.propiedad.direccion, v.propiedad.zona].filter(Boolean).join(' · ')}</div>
          </dd>
          <dt>A cargo de</dt>
          <dd>{v.agente.nombre}</dd>
          {v.estado === 'cancelada' && (
            <>
              <dt>Canceló</dt>
              <dd>
                {v.canceladaPor === 'interesado' ? 'El interesado, desde el enlace' : 'El equipo'}
                {v.motivoCancelacion ? ` · ${v.motivoCancelacion}` : ''}
              </dd>
            </>
          )}
          {v.interes !== null && (
            <>
              <dt>Interés</dt>
              <dd>
                {NOMBRE_INTERES[v.interes]} ({v.interes}/5)
              </dd>
            </>
          )}
          {v.notaInterna && (
            <>
              <dt>Nota interna</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{v.notaInterna}</dd>
            </>
          )}
          {v.devolucionPropietario && (
            <>
              <dt>Para el propietario</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{v.devolucionPropietario}</dd>
            </>
          )}
        </dl>

        {modo === 'ver' && (
          <div className="acciones">
            {wa && (
              <a className="btn sm" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>
            )}
            {v.puede.gestionar && conResultado && (
              <button type="button" className="btn sm p" onClick={() => setModo('resultado')}>
                Cargar devolución
              </button>
            )}
            {v.puede.gestionar && activa && v.estado === 'solicitada' && (
              <button type="button" className="btn sm" disabled={f.enviando} onClick={() => void accion({ accion: 'confirmar' })}>
                Confirmó
              </button>
            )}
            {v.puede.gestionar && activa && (
              <>
                <button type="button" className="btn sm" onClick={onReprogramar}>
                  Reprogramar
                </button>
                <button type="button" className="btn sm" onClick={() => setModo('cancelar')}>
                  Cancelar visita
                </button>
              </>
            )}
          </div>
        )}

        {modo === 'cancelar' && (
          <form method="post" onSubmit={enviarCancelar} noValidate>
            <Campo etiqueta="Motivo" nombre="motivoId" tipo="select" required opciones={motivos.map((m) => ({ valor: String(m.id), texto: m.nombre }))} error={f.campos.motivoId} />
            <Campo etiqueta="Detalle" nombre="nota" tipo="texto" maxLength={500} error={f.campos.nota} />
            <label className="chk">
              <input type="checkbox" name="avisar" defaultChecked /> Avisarle por correo
            </label>
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setModo('ver')}>
                Volver
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Cancelando…' : 'Cancelar la visita'}
              </button>
            </div>
          </form>
        )}

        {modo === 'resultado' && (
          <form method="post" onSubmit={enviarResultado} noValidate>
            <div className="seg" role="group" aria-label="Qué pasó">
              <button type="button" className={estado === 'realizada' ? 'on' : undefined} aria-pressed={estado === 'realizada'} onClick={() => setEstado('realizada')}>
                Fue
              </button>
              <button type="button" className={estado === 'ausente' ? 'on' : undefined} aria-pressed={estado === 'ausente'} onClick={() => setEstado('ausente')}>
                No vino
              </button>
            </div>
            {estado === 'realizada' && (
              <fieldset className="interes" aria-describedby={f.campos.interes ? 'interes-error' : undefined}>
                <legend>¿Cuánto le interesó?</legend>
                {NIVELES_INTERES.map((n) => (
                  <label key={n}>
                    <input type="radio" name="interes" value={n} required />
                    <span>
                      <b>{n}</b> {NOMBRE_INTERES[n]}
                    </span>
                  </label>
                ))}
                {f.campos.interes && (
                  <span id="interes-error" className="error">
                    {f.campos.interes}
                  </span>
                )}
              </fieldset>
            )}
            <Campo etiqueta="Nota interna" nombre="notaInterna" tipo="area" rows={2} maxLength={1000} ayuda="Solo la ve el equipo." error={f.campos.notaInterna} />
            {estado === 'realizada' && (
              <Campo etiqueta="Devolución para el propietario" nombre="devolucion" tipo="area" rows={3} maxLength={1000} ayuda="Sin datos del interesado: qué le pareció la propiedad." error={f.campos.devolucion} />
            )}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setModo('ver')}>
                Volver
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : 'Guardar devolución'}
              </button>
            </div>
          </form>
        )}
        {modo === 'ver' && !v.puede.gestionar && <EstadoChip tipo="pendiente">La gestiona {v.agente.nombre}</EstadoChip>}
      </div>
    </Dialogo>
  );
}
