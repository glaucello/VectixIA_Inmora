'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CANALES, NOMBRE_CANAL, NOMBRE_OPERACION_OPORTUNIDAD, OPERACIONES_DE, type ClaveEmbudo } from '@/dominio/crm';
import { api, post } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

type Elegida = { id: number; nombre: string; detalle: string };

/**
 * "+ Oportunidad" / "+ Propietario": carga manual de una consulta que llegó por teléfono, en la
 * oficina o por otro canal. Busca primero a la persona para no duplicarla.
 */
export function NuevaOportunidad({
  abierto,
  onCerrar,
  embudo,
  equipo,
  puedeAsignar,
  persona: fija,
}: {
  abierto: boolean;
  onCerrar: () => void;
  embudo: ClaveEmbudo;
  equipo: { id: number; nombre: string }[];
  puedeAsignar: boolean;
  /** Desde la ficha 360: la persona ya está elegida. */
  persona?: Elegida;
}) {
  const router = useRouter();
  const f = useEnvio();
  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState<Elegida[]>([]);
  const [elegida, setElegida] = useState<Elegida | null>(fija ?? null);
  const [modo, setModo] = useState<'buscar' | 'nueva'>('buscar');

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2 || elegida) return;
    const c = new AbortController();
    const h = setTimeout(() => {
      api<{ personas: Elegida[] }>(`/api/v1/personas?q=${encodeURIComponent(t)}`, { signal: c.signal })
        .then((r) => setResultados(r.personas))
        .catch(() => {});
    }, 250);
    return () => (clearTimeout(h), c.abort());
  }, [q, elegida]);

  const cerrar = () => {
    f.limpiar();
    setQ('');
    setResultados([]);
    setElegida(fija ?? null);
    setModo('buscar');
    onCerrar();
  };

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    void f.enviar(async () => {
      const r = await post<{ personaId: number; oportunidadId: number; oportunidadNueva: boolean }>('/api/v1/oportunidades', {
        personaId: modo === 'buscar' ? (elegida?.id ?? null) : null,
        persona: modo === 'nueva' ? { nombre: s('nombre') ?? '', apellido: s('apellido'), email: s('email'), telefono: s('telefono') } : undefined,
        embudo,
        operacion: s('operacion'),
        canal: s('canal'),
        propiedadCodigo: s('propiedadCodigo'),
        mensaje: s('mensaje'),
        titulo: s('titulo'),
        responsableId: puedeAsignar && s('responsableId') ? Number(s('responsableId')) : null,
      });
      cerrar();
      router.push(`/personas/${r.personaId}#op-${r.oportunidadId}`);
    });
  };

  const sinPersona = modo === 'buscar' && !elegida;
  return (
    <Dialogo abierto={abierto} titulo={embudo === 'demanda' ? 'Nueva oportunidad' : 'Nuevo propietario'} onCerrar={cerrar} ancho>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        {!fija && (
          <div className="seg" role="group" aria-label="Persona">
            <button type="button" className={modo === 'buscar' ? 'on' : undefined} aria-pressed={modo === 'buscar'} onClick={() => setModo('buscar')}>
              Ya está cargada
            </button>
            <button type="button" className={modo === 'nueva' ? 'on' : undefined} aria-pressed={modo === 'nueva'} onClick={() => (setModo('nueva'), setElegida(null))}>
              Persona nueva
            </button>
          </div>
        )}
        {modo === 'buscar' &&
          (elegida ? (
            <div className="elegida">
              <div>
                <b>{elegida.nombre}</b>
                {elegida.detalle && <div className="note">{elegida.detalle}</div>}
              </div>
              {!fija && (
                <button type="button" className="btn sm" onClick={() => (setElegida(null), setQ(''))}>
                  Cambiar
                </button>
              )}
            </div>
          ) : (
            <div className="fld">
              <label htmlFor="buscar-persona">Buscar por nombre, correo o teléfono</label>
              <input id="buscar-persona" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus autoComplete="off" />
              {q.trim().length >= 2 && (
                <ul className="resultados-persona" aria-label="Personas encontradas">
                  {resultados.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => setElegida(p)}>
                        <b>{p.nombre}</b>
                        <span className="note">{p.detalle}</span>
                      </button>
                    </li>
                  ))}
                  {resultados.length === 0 && (
                    <li className="note">
                      No hay nadie con esos datos.{' '}
                      <button type="button" className="linkbtn" onClick={() => setModo('nueva')}>
                        Cargar persona nueva
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </div>
          ))}
        {modo === 'nueva' && (
          <>
            <div className="f2">
              <Campo etiqueta="Nombre" nombre="nombre" required autoFocus maxLength={120} error={f.campos['persona.nombre']} />
              <Campo etiqueta="Apellido" nombre="apellido" maxLength={120} error={f.campos['persona.apellido']} />
            </div>
            <div className="f2">
              <Campo etiqueta="Teléfono o WhatsApp" nombre="telefono" tipo="tel" maxLength={40} error={f.campos['persona.telefono']} ayuda="Con código de área: 221 444-5566." />
              <Campo etiqueta="Correo" nombre="email" tipo="email" maxLength={254} error={f.campos['persona.email']} />
            </div>
          </>
        )}
        <div className="f2">
          <Campo etiqueta="Qué quiere" nombre="operacion" tipo="select" opciones={OPERACIONES_DE[embudo].map((o) => ({ valor: o, texto: NOMBRE_OPERACION_OPORTUNIDAD[o] }))} />
          <Campo
            etiqueta="Por dónde llegó"
            nombre="canal"
            tipo="select"
            defaultValue="telefono"
            opciones={CANALES.map((c) => ({ valor: c, texto: NOMBRE_CANAL[c] }))}
            ayuda="Teléfono y oficina cuentan como primer contacto."
          />
        </div>
        {embudo === 'demanda' ? (
          <Campo etiqueta="Código de la propiedad que consultó (opcional)" nombre="propiedadCodigo" maxLength={20} placeholder="P-0001" error={f.campos.propiedadCodigo} />
        ) : (
          <Campo etiqueta="Propiedad (dirección o descripción)" nombre="titulo" maxLength={160} placeholder="Casa en Villa Elisa, calle 12 n.º 345" error={f.campos.titulo} />
        )}
        <Campo etiqueta="Qué pidió o comentó" nombre="mensaje" tipo="area" rows={3} maxLength={4000} error={f.campos.mensaje} />
        {puedeAsignar && (
          <Campo
            etiqueta="Responsable"
            nombre="responsableId"
            tipo="select"
            opciones={[{ valor: '', texto: 'Asignación automática (captador, reglas o rotativa)' }, ...equipo.map((e) => ({ valor: String(e.id), texto: e.nombre }))]}
          />
        )}
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando || sinPersona}>
            {f.enviando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
