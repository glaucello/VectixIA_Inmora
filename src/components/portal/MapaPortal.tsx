'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MapaML, Marker, StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { urlMedio } from '@/dominio/medios';
import type { PuntoMapa, Zona } from '@/dominio/portal-busqueda';

interface Coleccion {
  type: 'FeatureCollection';
  features: { type: 'Feature'; geometry: { type: 'Point'; coordinates: number[] }; properties: PuntoMapa }[];
}

/** Estilo base de MapTiler (P-13): neutro; los pines llevan los colores de la marca por CSS. */
export const estiloMapa = (clave: string) => `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(clave)}`;
/** Textos propios de MapLibre (vienen en inglés). */
export const TEXTOS_MAPA = {
  'AttributionControl.ToggleAttribution': 'Ver las fuentes del mapa',
  'Map.Title': 'Mapa',
  'Marker.Title': 'Marcador',
  'NavigationControl.ZoomIn': 'Acercar',
  'NavigationControl.ZoomOut': 'Alejar',
  'Popup.Close': 'Cerrar',
  'CooperativeGesturesHandler.WindowsHelpText': 'Para acercar el mapa, usá Ctrl y la rueda',
  'CooperativeGesturesHandler.MacHelpText': 'Para acercar el mapa, usá ⌘ y la rueda',
  'CooperativeGesturesHandler.MobileHelpText': 'Mové el mapa con dos dedos',
};
const CENTRO_INICIAL: [number, number] = [-58.44, -34.61];

/** Carga MapLibre solo en el navegador y le indica el worker que servimos nosotros (sin CDN). */
export async function cargarMapLibre() {
  const ml = await import('maplibre-gl');
  ml.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${ml.getVersion()}`);
  return ml;
}

const texto = (s: string) => {
  const e = document.createElement('span');
  e.textContent = s;
  return e.innerHTML;
};

interface Props {
  clave: string;
  /** Query string de la búsqueda (sin zona ni página): define qué puntos se piden. */
  query: string;
  zona: Zona | null;
  resaltado: number | null;
  onResaltar: (id: number | null) => void;
  onBuscarZona: (z: Zona) => void;
  /** Otro estilo base (por defecto, el de MapTiler con la clave). */
  estilo?: StyleSpecification;
}

/**
 * Mapa de resultados con clustering (MapLibre agrupa en el worker). Los pines y los grupos son
 * botones HTML: se ven con los colores de la marca, se usan con teclado y no dependen de las
 * fuentes de MapTiler para el texto.
 */
export function MapaPortal({ clave, query, zona, resaltado, onResaltar, onBuscarZona, estilo }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaML | null>(null);
  const marcadores = useRef(new Map<string, Marker>());
  const [movido, setMovido] = useState(false);
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [cantidad, setCantidad] = useState<number | null>(null);
  const callbacks = useRef({ onResaltar, onBuscarZona });
  useEffect(() => {
    callbacks.current = { onResaltar, onBuscarZona };
  });
  const zonaInicial = useRef(zona);

  // Crear el mapa una sola vez.
  useEffect(() => {
    let cancelado = false;
    let quitarMarcadores = () => {};
    (async () => {
      try {
        const ml = await cargarMapLibre();
        if (cancelado || !caja.current) return;
        const m = new ml.Map({ container: caja.current, style: estilo ?? estiloMapa(clave), locale: TEXTOS_MAPA, center: CENTRO_INICIAL, zoom: 10, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
        mapa.current = m;
        m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
        m.touchZoomRotate.disableRotation();
        let conEstilo = false;
        m.once('style.load', () => {
          conEstilo = true;
        });
        m.on('error', (e) => {
          console.warn('[mapa]', e.error?.message ?? e);
          // Sin estilo no hay mapa (clave rechazada, sin conexión); una tesela suelta no lo rompe.
          if (!conEstilo) setEstado('error');
        });
        // Una sola tarjeta abierta. El clic en un pin también le llega al mapa: ese no la cierra.
        let popup: import('maplibre-gl').Popup | null = null;
        m.on('click', (e) => {
          if (!(e.originalEvent.target as Element | null)?.closest?.('.mapa-marcador')) popup?.remove();
        });
        // Solo si lo movió la persona (no el encuadre automático): ofrece buscar en esa zona. El gesto
        // se reconoce al empezar; al terminar (con inercia) el evento ya no trae el original.
        let porPersona = false;
        m.on('movestart', (e) => {
          porPersona = Boolean((e as { originalEvent?: unknown }).originalEvent);
        });
        m.on('moveend', () => {
          if (porPersona) setMovido(true);
          porPersona = false;
        });
        m.on('load', () => {
          m.addSource('props', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterRadius: 56, clusterMaxZoom: 16 });
          // Capa invisible: hace que la fuente se procese; lo visible son los marcadores HTML.
          m.addLayer({ id: 'props-base', type: 'circle', source: 'props', paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
          setEstado('listo');
        });

        const actualizar = () => {
          if (!m.getSource('props') || !m.isSourceLoaded('props')) return;
          const vistos = new Set<string>();
          for (const f of m.querySourceFeatures('props')) {
            const p = f.properties as Record<string, unknown>;
            const esGrupo = Boolean(p.cluster);
            const k = esGrupo ? `c${p.cluster_id}` : `p${p.id}`;
            if (vistos.has(k)) continue;
            vistos.add(k);
            if (marcadores.current.has(k)) continue;
            const [lon, lat] = (f.geometry as { coordinates: number[] }).coordinates as [number, number];
            const b = document.createElement('button');
            b.type = 'button';
            if (esGrupo) {
              const n = Number(p.point_count);
              b.className = 'mapa-grupo';
              b.textContent = String(n);
              b.setAttribute('aria-label', `${n} propiedades en esta zona. Acercar`);
              b.addEventListener('click', async () => {
                const z = await (m.getSource('props') as GeoJSONSource).getClusterExpansionZoom(Number(p.cluster_id));
                m.easeTo({ center: [lon, lat], zoom: z + 0.3 });
              });
            } else {
              const id = Number(p.id);
              b.className = 'mapa-pin';
              b.dataset.id = String(id);
              b.textContent = String(p.corto);
              b.setAttribute('aria-label', `${p.titulo}, ${p.precio}`);
              b.addEventListener('mouseenter', () => callbacks.current.onResaltar(id));
              b.addEventListener('focus', () => callbacks.current.onResaltar(id));
              b.addEventListener('click', () => {
                const foto = p.foto ? `<img src="${urlMedio(Number(p.foto), 'chica', true)}" alt="" width="240" height="180">` : '';
                popup?.remove();
                popup = new ml.Popup({ offset: 24, maxWidth: '260px', closeButton: true, closeOnClick: false })
                  .setLngLat([lon, lat])
                  .setHTML(`<a class="mapa-popup" href="/propiedad/${encodeURIComponent(String(p.slug))}">${foto}<b>${texto(String(p.precio))}</b><span>${texto(String(p.titulo))}</span></a>`)
                  .addTo(m);
              });
            }
            // MapLibre posiciona el contenedor con transform en línea; el botón va adentro para poder
            // agrandarlo al resaltarlo sin pisar esa posición.
            const contenedor = document.createElement('div');
            contenedor.className = 'mapa-marcador';
            contenedor.appendChild(b);
            marcadores.current.set(k, new ml.Marker({ element: contenedor, anchor: esGrupo ? 'center' : 'bottom' }).setLngLat([lon, lat]).addTo(m));
          }
          for (const [k, mk] of marcadores.current) {
            if (!vistos.has(k)) {
              mk.remove();
              marcadores.current.delete(k);
            }
          }
        };
        m.on('render', actualizar);
        quitarMarcadores = () => {
          for (const mk of marcadores.current.values()) mk.remove();
          marcadores.current.clear();
        };
      } catch (e) {
        console.warn('[mapa] no se pudo iniciar', e);
        if (!cancelado) setEstado('error');
      }
    })();
    return () => {
      cancelado = true;
      quitarMarcadores();
      mapa.current?.remove();
      mapa.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el estilo se fija al crear el mapa
  }, [clave]);

  // Pedir los puntos cada vez que cambian los filtros.
  useEffect(() => {
    if (estado !== 'listo' || !mapa.current) return;
    const m = mapa.current;
    const c = new AbortController();
    (async () => {
      try {
        const r = await fetch(`/api/v1/portal/propiedades/mapa${query}`, { signal: c.signal });
        if (!r.ok) throw new Error(String(r.status));
        const datos = (await r.json()) as Coleccion;
        for (const mk of marcadores.current.values()) mk.remove();
        marcadores.current.clear();
        (m.getSource('props') as GeoJSONSource).setData(datos);
        setCantidad(datos.features.length);
        const z = zonaInicial.current;
        if (z) {
          m.fitBounds([z.oeste, z.sur, z.este, z.norte], { duration: 0 });
          zonaInicial.current = null;
        } else if (datos.features.length) {
          let [o, s, e, n] = [180, 90, -180, -90];
          for (const f of datos.features) {
            const [lon, lat] = f.geometry.coordinates as [number, number];
            o = Math.min(o, lon);
            e = Math.max(e, lon);
            s = Math.min(s, lat);
            n = Math.max(n, lat);
          }
          m.fitBounds([o, s, e, n], { padding: 48, maxZoom: 15, duration: 0 });
        }
        setMovido(false);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setEstado('error');
      }
    })();
    return () => c.abort();
  }, [estado, query]);

  // Resaltar el pin de la tarjeta que se está mirando.
  useEffect(() => {
    for (const [k, mk] of marcadores.current) {
      const el = mk.getElement();
      const activo = resaltado !== null && k === `p${resaltado}`;
      el.firstElementChild?.classList.toggle('act', activo);
      el.style.zIndex = activo ? '2' : '';
    }
  }, [resaltado]);

  return (
    <div className="mapa-portal">
      <div ref={caja} className="mapa-lienzo" role="region" aria-label="Mapa de resultados. La lista tiene las mismas propiedades." />
      {estado === 'cargando' && <p className="mapa-aviso">Cargando el mapa…</p>}
      {estado === 'error' && <p className="mapa-aviso">No pudimos cargar el mapa. La lista sigue funcionando.</p>}
      {estado === 'listo' && cantidad === 0 && <p className="mapa-aviso">Ninguna propiedad de esta búsqueda tiene ubicación en el mapa.</p>}
      {movido && (
        <button
          type="button"
          className="btn sm dk mapa-zona"
          onClick={() => {
            const b = mapa.current?.getBounds();
            setMovido(false);
            if (b) callbacks.current.onBuscarZona({ sur: b.getSouth(), oeste: b.getWest(), norte: b.getNorth(), este: b.getEast() });
          }}
        >
          Buscar en esta zona
        </button>
      )}
    </div>
  );
}
