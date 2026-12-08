'use client';

import { useState } from 'react';
import { ErrorApi, mensajeError, post } from '@/lib/api';
import { AvisoError, Campo } from '../ui/Formulario';

type Tipo = 'consulta' | 'solicitud_visita' | 'tasacion';

/**
 * Formularios del portal: "Consultar" y "Pedir visita" en la ficha, y "Tasá tu propiedad". Entran al
 * CRM como una consulta más. El campo "sitio web" es una trampa para robots: está oculto para las
 * personas (y para los lectores de pantalla) y, si llega con algo, el servidor descarta el envío.
 */
export function FormularioConsulta({
  propiedadId,
  codigo,
  tipos,
  cuenta,
}: {
  /** En la ficha de una propiedad. Sin propiedad: formulario de tasación. */
  propiedadId?: number;
  codigo?: string;
  tipos?: string[];
  cuenta?: { nombre: string; email: string } | null;
}) {
  const tasacion = propiedadId === undefined;
  const [tipo, setTipo] = useState<Tipo>(tasacion ? 'tasacion' : 'consulta');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [listo, setListo] = useState(false);

  const enviar = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    const [nombre, ...resto] = (s('nombre') ?? '').split(/\s+/);
    setEnviando(true);
    setError(null);
    setCampos({});
    try {
      await post(
        '/api/v1/portal/consultas',
        {
          tipo,
          propiedadId: propiedadId ?? null,
          nombre: nombre ?? '',
          apellido: resto.join(' ') || null,
          email: s('email'),
          telefono: s('telefono'),
          mensaje: s('mensaje'),
          operacion: tasacion ? s('operacion') : null,
          tipoPropiedad: tasacion ? s('tipoPropiedad') : null,
          direccion: tasacion ? s('direccion') : null,
          aceptaPolitica: d.get('politica') === 'on',
          aceptaComunicaciones: d.get('novedades') === 'on',
          sitioWeb: s('sitioWeb'),
          origen: new URLSearchParams(location.search).get('utm_source')?.slice(0, 60) ?? null,
        },
        { sinRenovar: true },
      );
      setListo(true);
    } catch (e) {
      setError(mensajeError(e));
      if (e instanceof ErrorApi && e.campos) setCampos(Object.fromEntries(e.campos.map((c) => [c.campo, c.mensaje])));
    } finally {
      setEnviando(false);
    }
  };

  if (listo) {
    return (
      <div className="consulta-lista" role="status">
        <b>{tipo === 'tasacion' ? '¡Gracias! Recibimos tu pedido de tasación.' : tipo === 'solicitud_visita' ? '¡Gracias! Recibimos tu pedido de visita.' : '¡Gracias! Recibimos tu consulta.'}</b>
        <p>Te contactamos a la brevedad por teléfono o correo.</p>
        {!tasacion && (
          <button type="button" className="enlace" onClick={() => setListo(false)}>
            Enviar otra consulta
          </button>
        )}
      </div>
    );
  }

  return (
    <form className="form-consulta" method="post" onSubmit={(e) => void enviar(e)} noValidate aria-label={tasacion ? 'Pedir una tasación' : 'Consultar por esta propiedad'}>
      {!tasacion && (
        <div className="seg" role="group" aria-label="Qué querés hacer">
          <button type="button" className={tipo === 'consulta' ? 'on' : undefined} aria-pressed={tipo === 'consulta'} onClick={() => setTipo('consulta')}>
            Consultar
          </button>
          <button type="button" className={tipo === 'solicitud_visita' ? 'on' : undefined} aria-pressed={tipo === 'solicitud_visita'} onClick={() => setTipo('solicitud_visita')}>
            Pedir visita
          </button>
        </div>
      )}
      {error && <AvisoError>{error}</AvisoError>}
      {tasacion && (
        <>
          <Campo
            etiqueta="Qué querés hacer"
            nombre="operacion"
            tipo="select"
            defaultValue="venta"
            opciones={[
              { valor: 'venta', texto: 'Vender mi propiedad' },
              { valor: 'alquilar_propiedad', texto: 'Ponerla en alquiler' },
            ]}
          />
          <Campo
            etiqueta="Tipo de propiedad"
            nombre="tipoPropiedad"
            tipo="select"
            defaultValue=""
            opciones={[{ valor: '', texto: 'Elegí uno…' }, ...(tipos ?? []).map((t) => ({ valor: t, texto: t }))]}
          />
          <Campo etiqueta="Dónde está" nombre="direccion" required maxLength={200} autoComplete="street-address" placeholder="Calle 12 n.º 345, Villa Elisa" error={campos.direccion} />
        </>
      )}
      <Campo etiqueta="Nombre y apellido" nombre="nombre" required maxLength={200} autoComplete="name" defaultValue={cuenta?.nombre ?? ''} error={campos.nombre} />
      <Campo etiqueta="Teléfono o WhatsApp" nombre="telefono" tipo="tel" maxLength={40} autoComplete="tel" error={campos.telefono} ayuda="Con código de área. Dejanos teléfono o correo." />
      <Campo etiqueta="Correo" nombre="email" tipo="email" maxLength={254} autoComplete="email" defaultValue={cuenta?.email ?? ''} error={campos.email} />
      <Campo
        etiqueta={tasacion ? 'Contanos más (opcional)' : tipo === 'solicitud_visita' ? 'Qué días y horarios te quedan bien' : 'Mensaje'}
        nombre="mensaje"
        tipo="area"
        rows={3}
        maxLength={2000}
        defaultValue={!tasacion && codigo && tipo === 'consulta' ? `Hola, quiero más información sobre la propiedad ${codigo}.` : ''}
        error={campos.mensaje}
      />
      <div className="trampa" aria-hidden="true">
        <label>
          Sitio web
          <input type="text" name="sitioWeb" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" name="politica" required aria-invalid={campos.aceptaPolitica ? true : undefined} />
        <span>Acepto que usen mis datos para responder esta consulta.</span>
      </label>
      {campos.aceptaPolitica && <span className="error-campo">{campos.aceptaPolitica}</span>}
      <label className="check">
        <input type="checkbox" name="novedades" />
        <span>Quiero recibir propiedades parecidas y novedades.</span>
      </label>
      <button type="submit" className="btn p" disabled={enviando}>
        {enviando ? 'Enviando…' : tasacion ? 'Pedir tasación' : tipo === 'solicitud_visita' ? 'Pedir visita' : 'Enviar consulta'}
      </button>
    </form>
  );
}
