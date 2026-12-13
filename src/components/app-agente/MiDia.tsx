'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { admiteResultado, estaActiva, fechaAr, fechaLegible, horaAr, sumarDias } from '@/dominio/agenda';
import { claveSiguiente, urlComoLlegar, type MiDia as Datos } from '@/dominio/app-agente';
import { claveTelefono, numeroWhatsapp } from '@/dominio/telefono';
import { patch } from '@/lib/api';
import { ChipVisita } from '../agenda/ChipVisita';
import { IconoCasa, IconoChat, IconoRuta, IconoTelefono } from '../Iconos';
import { ChipTasacion } from '../tasaciones/ChipTasacion';
import { AvisoError, useEnvio } from '../ui/Formulario';
import { LlavesDia } from './LlavesDia';
import { SacarFotos } from './SacarFotos';

type VisitaDia = Datos['visitas'][number];
type TasacionDia = Datos['tasaciones'][number];

/** Nombre del día elegido: "Hoy", "Mañana", "Ayer" o nada. */
const relativo = (fecha: string, hoy: string) => (fecha === hoy ? 'Hoy' : fecha === sumarDias(hoy, 1) ? 'Mañana' : fecha === sumarDias(hoy, -1) ? 'Ayer' : null);
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "Mi día": lo que tiene a cargo la persona, en orden, con todo lo que necesita en la calle. */
export function MiDia({ d, usuarioId, ahoraIso }: { d: Datos; usuarioId: number; ahoraIso: string }) {
  const ahora = new Date(ahoraIso);
  const hoy = fechaAr(ahora);
  const rel = relativo(d.fecha, hoy);
  const legible = `${DIAS[new Date(`${d.fecha}T12:00:00Z`).getUTCDay()]} ${fechaLegible(d.fecha, hoy)}`;
  const items = [...d.visitas.map((v) => ({ inicio: v.inicio, v, t: null })), ...d.tasaciones.map((t) => ({ inicio: t.inicio, v: null, t }))].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const siguiente = d.fecha === hoy ? claveSiguiente(d, ahora) : null;
  const url = (f: string) => (f === hoy ? '/hoy' : `/hoy?dia=${f}`);
  return (
    <>
      <div className="dia-cab">
        <h1>{rel ? `${rel}, ${legible}` : legible[0]!.toUpperCase() + legible.slice(1)}</h1>
        <nav className="seg" aria-label="Cambiar de día">
          <Link href={url(sumarDias(d.fecha, -1))} aria-label="Día anterior">
            ‹
          </Link>
          <Link href="/hoy" aria-current={d.fecha === hoy ? 'date' : undefined}>
            Hoy
          </Link>
          <Link href={url(sumarDias(d.fecha, 1))} aria-label="Día siguiente">
            ›
          </Link>
        </nav>
      </div>

      {d.pendientes.length > 0 && (
        <section className="card" aria-labelledby="h-pendientes">
          <h2 id="h-pendientes">{d.pendientes.length === 1 ? 'Te falta una devolución' : `Te faltan ${d.pendientes.length} devoluciones`}</h2>
          <ul className="dia-pendientes">
            {d.pendientes.map((v) => (
              <li key={v.id}>
                <span>
                  <b>{v.persona.nombre}</b>
                  <span className="note">
                    {v.propiedad.codigo}, {fechaLegible(fechaAr(new Date(v.inicio)), hoy)} a las {horaAr(new Date(v.inicio))}
                  </span>
                </span>
                <Link className="btn sm" href={`/hoy/visita/${v.id}`} aria-label={`Cargar la devolución de ${v.persona.nombre}`}>
                  Cargar
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length === 0 ? (
        <section className="card dia-vacio">
          <p>{rel ? `${rel} no tenés` : 'Ese día no tenés'} visitas ni tasaciones.</p>
          <Link className="btn" href={`/agenda?desde=${d.fecha}`}>
            Ir a la agenda
          </Link>
        </section>
      ) : (
        <ol className="dia" aria-label={`Agenda del ${legible}`}>
          {items.map(({ v, t }) =>
            v ? (
              <li key={`v${v.id}`}>
                <ItemVisita v={v} ahora={ahora} usuarioId={usuarioId} abierta={siguiente === `v${v.id}`} />
              </li>
            ) : t ? (
              <li key={`t${t.id}`}>
                <ItemTasacion t={t} usuarioId={usuarioId} abierta={siguiente === `t${t.id}`} enlace={d.puede.tasaciones} />
              </li>
            ) : null,
          )}
        </ol>
      )}
    </>
  );
}

function ItemVisita({ v, ahora, usuarioId, abierta }: { v: VisitaDia; ahora: Date; usuarioId: number; abierta: boolean }) {
  const router = useRouter();
  const f = useEnvio();
  const clave = claveTelefono(v.persona.telefono);
  const wa = numeroWhatsapp(clave);
  const confirmar = () =>
    f.enviar(async () => {
      await patch(`/api/v1/visitas/${v.id}`, { accion: 'confirmar' });
      router.refresh();
    });
  return (
    <details className={`dia-item${abierta ? ' sigue' : ''}${estaActiva(v) ? '' : ' cerrada'}`} open={abierta}>
      <summary>
        <span className="h">{horaAr(new Date(v.inicio))}</span>
        <span className="q">
          <b>{v.persona.nombre}</b>
          <span>
            Visita a {v.propiedad.codigo}, {v.propiedad.direccion ?? v.propiedad.zona}
          </span>
          <ChipVisita v={v} ahora={ahora} />
        </span>
      </summary>
      <div className="cuerpo">
        {admiteResultado(v, ahora) && (
          <Link className="btn p" href={`/hoy/visita/${v.id}`}>
            Cargar devolución
          </Link>
        )}
        <div className="dia-acciones">
          <a className="btn" href={urlComoLlegar(v.lugar.destino)} target="_blank" rel="noopener noreferrer">
            <IconoRuta tam={20} /> Cómo llegar
          </a>
          <Link className="btn" href={`/hoy/propiedad/${v.propiedad.id}`}>
            <IconoCasa tam={20} /> Ver ficha
          </Link>
          {wa && (
            <a className="btn" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">
              <IconoChat tam={20} /> WhatsApp
            </a>
          )}
          {clave && (
            <a className="btn" href={`tel:${clave}`}>
              <IconoTelefono tam={20} /> Llamar
            </a>
          )}
        </div>
        <SacarFotos propiedadId={v.propiedad.id} lugar={v.lugar.lugarFotos} />
        <LlavesDia llaves={v.lugar.llaves} usuarioId={usuarioId} fin={v.fin} />
        {v.notaInterna && <p className="dia-nota">{v.notaInterna}</p>}
        {f.error && <AvisoError>{f.error}</AvisoError>}
        {estaActiva(v) && (
          <div className="dia-enlaces">
            {v.estado === 'solicitada' && (
              <button type="button" className="btn sm" disabled={f.enviando} onClick={() => void confirmar()}>
                {f.enviando ? 'Guardando…' : 'Ya me confirmó'}
              </button>
            )}
            <Link className="linkbtn" href={`/agenda?desde=${fechaAr(new Date(v.inicio))}&visita=${v.id}`}>
              Reprogramar o cancelar
            </Link>
          </div>
        )}
      </div>
    </details>
  );
}

function ItemTasacion({ t, usuarioId, abierta, enlace }: { t: TasacionDia; usuarioId: number; abierta: boolean; enlace: boolean }) {
  return (
    <details className={`dia-item${abierta ? ' sigue' : ''}${t.estado === 'agendada' ? '' : ' cerrada'}`} open={abierta}>
      <summary>
        <span className="h">{horaAr(new Date(t.inicio))}</span>
        <span className="q">
          <b>{t.propietario ?? 'Sin propietario cargado'}</b>
          <span>
            Tasación de {t.codigo}, {t.direccion}
          </span>
          <ChipTasacion t={t} />
        </span>
      </summary>
      <div className="cuerpo">
        <div className="dia-acciones">
          <a className="btn" href={urlComoLlegar(t.lugar.destino)} target="_blank" rel="noopener noreferrer">
            <IconoRuta tam={20} /> Cómo llegar
          </a>
          {enlace && (
            <Link className="btn" href={`/tasaciones/${t.id}`}>
              Ver tasación
            </Link>
          )}
        </div>
        {t.lugar.id > 0 && <SacarFotos propiedadId={t.lugar.id} lugar={t.lugar.lugarFotos} />}
        {t.lugar.llaves.length > 0 && <LlavesDia llaves={t.lugar.llaves} usuarioId={usuarioId} fin={t.fin} />}
      </div>
    </details>
  );
}
