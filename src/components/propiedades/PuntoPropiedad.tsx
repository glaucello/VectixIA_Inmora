'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MapaML } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { coordenadasTexto, distanciaMetros, enArgentina, leerCoordenadas, type Punto } from '@/dominio/propiedades';
import { put } from '@/lib/api';
import { cargarMapLibre, estiloMapa, TEXTOS_MAPA } from '../portal/MapaPortal';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

/** Más lejos que esto de su barrio o localidad, se avisa (no se impide: hay localidades extensas). */
const LEJOS_METROS = 10_000;

interface Props {
  propiedadId: number;
  /** Posición guardada; sin confirmar es el centro de la zona. */
  guardado: Punto;
  confirmado: boolean;
  centroZona: Punto | null;
  zona: string;
  direccion: string | null;
  /** Clave de MapTiler; sin ella se carga pegando las coordenadas. */
  clave: string | null;
  puedeEditar: boolean;
}

/** Punto exacto de la propiedad: privado, lo usa "Cómo llegar". El portal muestra el público. */
export function PuntoPropiedad(p: Props) {
  // Se guarda acá y no se refresca la página: el formulario de al lado puede tener cambios sin guardar.
  const [actual, setActual] = useState({ punto: p.guardado, confirmado: p.confirmado });
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState('');

  return (
    <section className="card" aria-labelledby="h-punto">
      <h2 id="h-punto">Punto en el mapa</h2>
      <p className="note">
        {actual.confirmado
          ? 'El punto exacto está marcado. “Cómo llegar” lleva hasta ahí.'
          : 'Falta marcar el punto exacto. Mientras tanto se usa el centro de la zona, y “Cómo llegar” busca la dirección escrita.'}
      </p>
      {p.puedeEditar && (
        <div className="acciones">
          <button type="button" className={actual.confirmado ? 'btn sm' : 'btn sm dk'} onClick={() => (setAviso(''), setAbierto(true))}>
            {actual.confirmado ? 'Corregir el punto' : 'Marcar el punto'}
          </button>
        </div>
      )}
      <p className="note" role="status">
        {aviso}
      </p>
      <Dialogo abierto={abierto} ancho titulo="Punto exacto de la propiedad" onCerrar={() => setAbierto(false)}>
        <Elegir
          {...p}
          guardado={actual.punto}
          confirmado={actual.confirmado}
          onCerrar={() => setAbierto(false)}
          onGuardado={(punto) => {
            setActual({ punto, confirmado: true });
            setAviso('Punto guardado.');
            setAbierto(false);
          }}
        />
      </Dialogo>
    </section>
  );
}

function Elegir({ propiedadId, guardado, confirmado, centroZona, zona, direccion, clave, onCerrar, onGuardado }: Props & { onCerrar: () => void; onGuardado: (p: Punto) => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaML | null>(null);
  const [punto, setPunto] = useState<Punto | null>(confirmado ? guardado : null);
  const [escrito, setEscrito] = useState(confirmado ? coordenadasTexto(guardado) : '');
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const inicial = useRef({ guardado, confirmado });
  const marco = useRef<HTMLDivElement>(null);
  const f = useEnvio();

  // Con mapa, el foco empieza ahí: en el campo de texto abriría el teclado del celular.
  useEffect(() => {
    const k = requestAnimationFrame(() => marco.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(k);
  }, []);

  useEffect(() => {
    if (!clave) return;
    let cancelado = false;
    (async () => {
      try {
        const ml = await cargarMapLibre();
        if (cancelado || !caja.current) return;
        const { guardado: g, confirmado: c } = inicial.current;
        const m = new ml.Map({
          container: caja.current,
          style: estiloMapa(clave),
          locale: TEXTOS_MAPA,
          center: [g.lon, g.lat],
          zoom: c ? 17 : 14,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          // El pin está fijo en el centro: acercar no puede correrlo.
          scrollZoom: { around: 'center' },
          touchZoomRotate: { around: 'center' },
          doubleClickZoom: false,
        });
        mapa.current = m;
        m.touchZoomRotate.disableRotation();
        m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
        m.once('style.load', () => setEstado('listo'));
        m.on('error', (e) => {
          console.warn('[mapa]', e.error?.message ?? e);
          // Antes de tener el estilo, un error deja el mapa vacío (clave rechazada, sin conexión).
          setEstado((x) => (x === 'cargando' ? 'error' : x));
        });
        m.on('click', (e) => m.easeTo({ center: e.lngLat }, { porPersona: true }));
        // Solo cuenta lo que mueve la persona: ni el encuadre inicial ni las coordenadas pegadas.
        m.on('move', (e) => {
          const x = e as { originalEvent?: unknown; porPersona?: boolean };
          if (!x.originalEvent && !x.porPersona) return;
          const { lat, lng } = m.getCenter();
          const nuevo = { lat: redondear(lat), lon: redondear(lng) };
          setPunto(nuevo);
          setEscrito(coordenadasTexto(nuevo));
        });
      } catch (e) {
        console.warn('[mapa] no se pudo iniciar', e);
        if (!cancelado) setEstado('error');
      }
    })();
    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
    };
  }, [clave]);

  const alEscribir = (t: string) => {
    f.limpiar();
    setEscrito(t);
    const c = leerCoordenadas(t);
    const valido = c && enArgentina(c) ? c : null;
    setPunto(valido);
    if (valido) mapa.current?.jumpTo({ center: [valido.lon, valido.lat], zoom: Math.max(mapa.current.getZoom(), 17) });
  };

  const leido = leerCoordenadas(escrito);
  const errorEscrito = !escrito.trim() || punto ? undefined : leido ? 'Ese punto queda fuera de la Argentina. Revisá el orden: primero la latitud, después la longitud.' : 'Pegá los dos números separados por una coma, como -34.5889, -58.4305.';
  const lejos = punto && centroZona ? distanciaMetros(punto, centroZona) : 0;
  const busqueda = [direccion, zona, 'Argentina'].filter(Boolean).join(', ');

  return (
    <form
      method="post"
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!punto) return;
        void f.enviar(async () => {
          await put(`/api/v1/propiedades/${propiedadId}/ubicacion`, punto);
          onGuardado(punto);
        });
      }}
    >
      <p className="note">
        {clave && estado !== 'error' ? 'Mové el mapa hasta que el pin quede sobre la propiedad, o tocá el lugar. ' : ''}
        Este punto solo lo ve el equipo; el sitio respeta lo elegido en “Ubicación en el mapa del portal”.
      </p>
      {f.error && <AvisoError>{f.error}</AvisoError>}
      {clave && (
        <div ref={marco} tabIndex={-1} className="mapa-punto" data-estado={estado}>
          <div ref={caja} className="mapa-lienzo" role="region" aria-label="Mapa para marcar la propiedad. Con las flechas se mueve y con más y menos se acerca." />
          {estado === 'listo' && <span className="mapa-punto-pin" aria-hidden="true" />}
          {estado === 'cargando' && <p className="mapa-aviso">Cargando el mapa…</p>}
          {estado === 'error' && <p className="mapa-aviso">No pudimos cargar el mapa. Podés pegar las coordenadas abajo.</p>}
        </div>
      )}
      <Campo etiqueta="Coordenadas" nombre="coordenadas" autoComplete="off" maxLength={400} value={escrito} onChange={(e) => alEscribir(e.target.value)} error={errorEscrito ?? f.campos.lat ?? f.campos.lon} ayuda="En Google Maps: clic derecho sobre el lugar (en el celular, mantené apretado) y copiá los números." />
      <p className="note">
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(busqueda)}`} target="_blank" rel="noopener noreferrer">
          Buscar la dirección en Google Maps
        </a>
      </p>
      {lejos > LEJOS_METROS && (
        <p className="note" role="status">
          <b>Revisalo:</b> el punto queda a {Math.round(lejos / 1000)} km del centro de {zona.split(',')[0]}.
        </p>
      )}
      <div className="acciones">
        <button type="button" className="btn" onClick={onCerrar}>
          Cancelar
        </button>
        <button type="submit" className="btn p" disabled={!punto || f.enviando}>
          {f.enviando ? 'Guardando…' : 'Guardar el punto'}
        </button>
      </div>
    </form>
  );
}

const redondear = (n: number) => Math.round(n * 1e7) / 1e7;
