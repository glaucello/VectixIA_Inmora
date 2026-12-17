'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CANALES_ENVIO, MAX_POR_SELECCION, NOMBRE_CANAL_ENVIO, type CanalEnvio, type Candidata } from '@/dominio/agenda';
import { api, post } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

interface Resultado {
  enlace: string;
  whatsapp: string | null;
  correo: boolean;
  cantidad: number;
}

/**
 * "Enviar propiedades": sugeridas según lo que busca (o buscando por código, título o zona), se
 * eligen hasta 12 y se mandan por correo, WhatsApp o enlace. El enlace se muestra una sola vez.
 */
export function DialogoEnviar({
  abierto,
  onCerrar,
  oportunidadId,
  contacto,
}: {
  abierto: boolean;
  onCerrar: () => void;
  oportunidadId: number;
  contacto: { email: boolean; whatsapp: boolean };
}) {
  const router = useRouter();
  const f = useEnvio();
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<Candidata[] | null>(null);
  const [elegidas, setElegidas] = useState<Map<number, Candidata>>(new Map());
  const [canal, setCanal] = useState<CanalEnvio>(contacto.email ? 'email' : contacto.whatsapp ? 'whatsapp' : 'enlace');
  const [hecho, setHecho] = useState<Resultado | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const c = new AbortController();
    const t = setTimeout(
      () => {
        api<{ propiedades: Candidata[] }>(`/api/v1/oportunidades/${oportunidadId}/enviadas?q=${encodeURIComponent(q.trim())}`, { signal: c.signal })
          .then((r) => setLista(r.propiedades))
          .catch(() => {});
      },
      q ? 250 : 0,
    );
    return () => (clearTimeout(t), c.abort());
  }, [abierto, q, oportunidadId]);

  const cerrar = () => {
    if (hecho) router.refresh();
    f.limpiar();
    setQ('');
    setLista(null);
    setElegidas(new Map());
    setHecho(null);
    setCopiado(false);
    onCerrar();
  };

  const alternar = (c: Candidata) =>
    setElegidas((m) => {
      const n = new Map(m);
      if (n.has(c.id)) n.delete(c.id);
      else if (n.size < MAX_POR_SELECCION) n.set(c.id, c);
      return n;
    });

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const mensaje = String(new FormData(ev.currentTarget).get('mensaje') ?? '').trim() || null;
    void f.enviar(async () => {
      const r = await post<Resultado>(`/api/v1/oportunidades/${oportunidadId}/enviadas`, { propiedades: [...elegidas.keys()], canal, mensaje });
      setHecho(r);
      if (r.whatsapp) window.open(r.whatsapp, '_blank', 'noopener');
    });
  };

  const copiar = async () => {
    if (!hecho) return;
    try {
      await navigator.clipboard.writeText(hecho.enlace);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <Dialogo abierto={abierto} titulo="Enviar propiedades" onCerrar={cerrar} ancho>
      {hecho ? (
        <div className="dlg-cuerpo">
          <p role="status">
            {hecho.cantidad === 1 ? 'Se registró el envío de 1 propiedad' : `Se registró el envío de ${hecho.cantidad} propiedades`}
            {hecho.correo ? ': el correo sale en unos minutos.' : '.'}
          </p>
          {hecho.whatsapp && (
            <p>
              <a className="btn p" href={hecho.whatsapp} target="_blank" rel="noopener noreferrer">
                Abrir WhatsApp con el mensaje
              </a>
            </p>
          )}
          <div className="fld">
            <label htmlFor="enlace-seleccion">Enlace para la persona</label>
            <input id="enlace-seleccion" readOnly value={hecho.enlace} onFocus={(e) => e.currentTarget.select()} />
            <span className="ayuda">Se muestra una sola vez: si lo necesitás de nuevo, mandá otra selección.</span>
          </div>
          <div className="acciones">
            <button type="button" className="btn" onClick={() => void copiar()}>
              {copiado ? 'Copiado' : 'Copiar enlace'}
            </button>
            <button type="button" className="btn p" onClick={cerrar}>
              Listo
            </button>
          </div>
        </div>
      ) : (
        <form method="post" onSubmit={enviar} noValidate>
          {f.error && <AvisoError>{f.error}</AvisoError>}
          <div className="fld">
            <label htmlFor="buscar-enviar">Buscar por código, título o barrio</label>
            <input id="buscar-enviar" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Vacío: las que coinciden con lo que busca" />
          </div>
          <fieldset className="candidatas">
            <legend>
              {q.trim() ? 'Resultados' : 'Las que coinciden con lo que busca'} · elegidas {elegidas.size} de {MAX_POR_SELECCION}
            </legend>
            {lista === null && <p className="note">Buscando…</p>}
            {lista?.length === 0 && <p className="note">{q.trim() ? 'No hay propiedades publicadas con ese texto.' : 'No hay publicadas que coincidan. Buscá por código o barrio.'}</p>}
            <ul>
              {lista?.map((c) => (
                <li key={c.id}>
                  <label className={elegidas.has(c.id) ? 'on' : undefined}>
                    <input type="checkbox" checked={elegidas.has(c.id)} onChange={() => alternar(c)} disabled={!elegidas.has(c.id) && elegidas.size >= MAX_POR_SELECCION} />
                    <span>
                      <span>
                        <b>{c.codigo}</b> · {c.titulo}
                      </span>
                      <span className="note">
                        {c.puntaje !== undefined && `${c.puntaje} % de coincidencia · `}
                        {c.ubicacion} · {c.precio}
                        {c.yaEnviada && ' · ya se la mandaste'}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <fieldset className="seg-campo">
            <legend>Cómo se la mandás</legend>
            <div className="seg" role="radiogroup" aria-label="Canal">
              {CANALES_ENVIO.map((x) => {
                const posible = x === 'enlace' || (x === 'email' ? contacto.email : contacto.whatsapp);
                return (
                  <button key={x} type="button" role="radio" aria-checked={canal === x} className={canal === x ? 'on' : undefined} disabled={!posible} onClick={() => setCanal(x)} title={posible ? undefined : x === 'email' ? 'No tiene correo' : 'No tiene teléfono'}>
                    {NOMBRE_CANAL_ENVIO[x]}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Campo etiqueta="Mensaje (opcional)" nombre="mensaje" tipo="area" rows={2} maxLength={1000} error={f.campos.mensaje} />
          <div className="acciones">
            <button type="button" className="btn" onClick={cerrar}>
              Cancelar
            </button>
            <button type="submit" className="btn p" disabled={f.enviando || elegidas.size === 0}>
              {f.enviando ? 'Enviando…' : `Enviar ${elegidas.size || ''}`.trim()}
            </button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
