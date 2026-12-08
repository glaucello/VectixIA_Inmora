'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { detalleTarjeta, NOMBRE_CANAL, NOMBRE_OPERACION_OPORTUNIDAD, OPERACIONES_DE, tiempoRelativo, type Etapa, type TarjetaOportunidad, type Tablero as DatosTablero } from '@/dominio/crm';
import { ChipSla, fechaCorta, montoTexto } from './comun';
import { NuevaOportunidad } from './NuevaOportunidad';
import { useMover } from './useMover';

/**
 * Embudo Kanban (bocetos "Embudo de demanda" y "Embudo de captación"). Se arrastra con el mouse y,
 * para teclado y pantallas táctiles, cada tarjeta tiene un selector "Mover a". En el teléfono, una
 * pestaña por etapa. Las columnas Ganada y Perdida muestran los cierres de los últimos 30 días.
 */
export function Tablero({ datos, filtros, usuarioId }: { datos: DatosTablero; filtros: { q: string; op: string; resp: string; mias: boolean }; usuarioId: number }) {
  const { embudo, tarjetas, puede } = datos;
  const { mover, dialogos } = useMover(datos.motivos);
  const [arrastrada, setArrastrada] = useState<TarjetaOportunidad | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  const [activa, setActiva] = useState<number>(embudo.etapas[0]?.id ?? 0);
  const [nueva, setNueva] = useState(false);
  const ahora = new Date();

  const deEtapa = (e: Etapa) => tarjetas.filter((t) => t.etapaId === e.id);
  const soltar = (e: Etapa) => {
    setSobre(null);
    if (arrastrada && arrastrada.etapaId !== e.id) void mover({ id: arrastrada.id, nombre: arrastrada.persona.nombre }, e);
    setArrastrada(null);
  };
  const sinContactar = tarjetas.filter((t) => t.sla?.estado === 'vencido').length;

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">{embudo.clave === 'demanda' ? 'Embudo de demanda' : 'Embudo de captación'}</h1>
          <p className="note">
            {embudo.clave === 'demanda' ? 'Compradores e inquilinos' : 'Propietarios que quieren vender o alquilar'}
            {datos.slaMinutos > 0 && ` · primera respuesta en menos de ${datos.slaMinutos} min`}
            {sinContactar > 0 && ` · ${sinContactar} con el plazo vencido`}
          </p>
        </div>
        {puede.crear && (
          <button type="button" className="btn p" onClick={() => setNueva(true)}>
            + {embudo.clave === 'demanda' ? 'Oportunidad' : 'Propietario'}
          </button>
        )}
      </div>

      <form className="filtros-tablero row" method="get" role="search" aria-label="Filtrar el tablero">
        <label className="srch">
          <span className="sr-only">Buscar</span>
          <input type="search" name="q" defaultValue={filtros.q} placeholder="Buscar por nombre, correo o código" />
        </label>
        <label className="sl">
          <span>Operación</span>
          <select name="op" defaultValue={filtros.op}>
            <option value="">Todas</option>
            {OPERACIONES_DE[embudo.clave].map((o) => (
              <option key={o} value={o}>
                {NOMBRE_OPERACION_OPORTUNIDAD[o]}
              </option>
            ))}
          </select>
        </label>
        {puede.verTodos && (
          <label className="sl">
            <span>Responsable</span>
            <select name="resp" defaultValue={filtros.mias ? String(usuarioId) : filtros.resp}>
              <option value="">Todo el equipo</option>
              {datos.equipo.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.id === usuarioId ? `${e.nombre} (yo)` : e.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" className="btn">
          Filtrar
        </button>
        {(filtros.q || filtros.op || filtros.resp || filtros.mias) && (
          <Link className="btn" href={`/${embudo.clave}`}>
            Limpiar
          </Link>
        )}
      </form>

      <div className="tabs tabs-etapa" role="tablist" aria-label="Etapas del embudo">
        {embudo.etapas.map((e) => (
          <a
            key={e.id}
            href={`#etapa-${e.id}`}
            role="tab"
            aria-selected={activa === e.id}
            className={activa === e.id ? 'on' : undefined}
            onClick={(ev) => {
              ev.preventDefault();
              setActiva(e.id);
            }}
          >
            {e.nombre} ({deEtapa(e).length})
          </a>
        ))}
      </div>

      {/* tabIndex: el tablero se desplaza de costado; así también se puede desplazar con el teclado. */}
      <section className="board" style={{ gridTemplateColumns: `repeat(${embudo.etapas.length}, minmax(210px, 1fr))` }} aria-label={embudo.nombre} tabIndex={0}>
        {embudo.etapas.map((e) => {
          const lista = deEtapa(e);
          return (
            <div
              key={e.id}
              id={`etapa-${e.id}`}
              className={`col${activa === e.id ? ' activa' : ''}${sobre === e.id ? ' destino' : ''}${e.resultado !== 'abierta' ? ` cierre ${e.resultado}` : ''}`}
              role="region"
              aria-label={`${e.nombre}: ${lista.length}`}
              onDragOver={(ev) => {
                if (!puede.editar || !arrastrada) return;
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                soltar(e);
              }}
            >
              <header>
                <span>{e.nombre}</span>
                <span className="n">{lista.length}</span>
              </header>
              {e.resultado !== 'abierta' && <p className="note">Últimos 30 días.</p>}
              {lista.length === 0 && e.resultado === 'abierta' && <p className="note">Sin oportunidades.</p>}
              {lista.map((t) => (
                <Tarjeta
                  key={t.id}
                  t={t}
                  etapas={embudo.etapas}
                  verResponsable={puede.verTodos}
                  puedeEditar={puede.editar}
                  arrastrando={arrastrada?.id === t.id}
                  onArrastrar={setArrastrada}
                  onMover={(destino) => void mover({ id: t.id, nombre: t.persona.nombre }, destino)}
                  ahora={ahora}
                />
              ))}
            </div>
          );
        })}
      </section>
      {tarjetas.length === 0 && !filtros.q && !filtros.op && !filtros.resp && (
        <p className="note">
          Todavía no hay oportunidades. Llegan solas desde el formulario del portal y la API de WhatsApp, o se cargan con «+ {embudo.clave === 'demanda' ? 'Oportunidad' : 'Propietario'}».
        </p>
      )}
      {dialogos}
      <NuevaOportunidad abierto={nueva} onCerrar={() => setNueva(false)} embudo={embudo.clave} equipo={datos.equipo} puedeAsignar={puede.asignar} />
    </>
  );
}

function Tarjeta({
  t,
  etapas,
  verResponsable,
  puedeEditar,
  arrastrando,
  onArrastrar,
  onMover,
  ahora,
}: {
  t: TarjetaOportunidad;
  etapas: Etapa[];
  verResponsable: boolean;
  puedeEditar: boolean;
  arrastrando: boolean;
  onArrastrar: (t: TarjetaOportunidad | null) => void;
  onMover: (e: Etapa) => void;
  ahora: Date;
}) {
  const monto = montoTexto(t.monto, t.moneda);
  const accionVencida = t.proximaAccionEn !== null && new Date(t.proximaAccionEn) < ahora;
  return (
    <article
      className={`card pc${arrastrando ? ' arrastrando' : ''}`}
      draggable={puedeEditar}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        onArrastrar(t);
      }}
      onDragEnd={() => onArrastrar(null)}
      aria-label={t.persona.nombre}
    >
      <Link className="tit" href={`/personas/${t.persona.id}#op-${t.id}`}>
        {t.persona.corto}
      </Link>
      <span className="note">{detalleTarjeta(t)}</span>
      {t.sla && <ChipSla sla={t.sla} ahora={ahora} />}
      {t.proximaAccion && (
        <span className={accionVencida ? 'st warn' : 'note'}>
          {accionVencida ? '! ' : ''}
          {t.proximaAccion}
          {t.proximaAccionEn && ` · ${fechaCorta(t.proximaAccionEn)}`}
        </span>
      )}
      {monto && <span className="am">{monto}</span>}
      <div className="ft2">
        <span className="note">
          {t.canal ? `${NOMBRE_CANAL[t.canal]} · ` : ''}
          {tiempoRelativo(t.actualizadoEn, ahora)}
        </span>
        {verResponsable && (t.responsable ? <span className="chip">{t.responsable.nombre}</span> : <EstadoChip tipo="atencion">Sin responsable</EstadoChip>)}
      </div>
      {puedeEditar && (
        <label className="sl">
          <span>Mover a</span>
          <select
            value=""
            onChange={(e) => {
              const destino = etapas.find((x) => x.id === Number(e.target.value));
              if (destino) onMover(destino);
            }}
          >
            <option value="">Elegí una etapa…</option>
            {etapas
              .filter((x) => x.id !== t.etapaId)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
          </select>
        </label>
      )}
    </article>
  );
}
