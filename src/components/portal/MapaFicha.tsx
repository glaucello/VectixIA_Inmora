'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { cargarMapLibre, estiloMapa, TEXTOS_MAPA } from './MapaPortal';

/**
 * Ubicación en la ficha. Con ubicación aproximada se dibuja un área de ~300 m (nunca un pin en la
 * puerta); con la exacta, un pin. El punto ya viene desplazado del servidor.
 */
export function MapaFicha({ clave, lat, lon, exacta, estilo }: { clave: string; lat: number; lon: number; exacta: boolean; estilo?: import('maplibre-gl').StyleSpecification }) {
  const caja = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let m: import('maplibre-gl').Map | null = null;
    let cancelado = false;
    (async () => {
      try {
        const ml = await cargarMapLibre();
        if (cancelado || !caja.current) return;
        m = new ml.Map({ container: caja.current, style: estilo ?? estiloMapa(clave), locale: TEXTOS_MAPA, center: [lon, lat], zoom: exacta ? 15 : 14.5, attributionControl: { compact: true }, cooperativeGestures: true, dragRotate: false });
        m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
        const color = getComputedStyle(document.documentElement).getPropertyValue('--marca-secundario').trim() || '#16B8D4';
        if (exacta) {
          const pin = document.createElement('div');
          pin.className = 'mapa-pin-ficha';
          new ml.Marker({ element: pin, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(m);
        } else {
          m.on('load', () => {
            // Círculo de 300 m en píxeles según el zoom: se aproxima con un polígono de 48 lados.
            const puntos: number[][] = [];
            for (let k = 0; k <= 48; k++) {
              const a = (k / 48) * 2 * Math.PI;
              puntos.push([lon + (300 * Math.sin(a)) / (111_320 * Math.cos((lat * Math.PI) / 180)), lat + (300 * Math.cos(a)) / 111_320]);
            }
            m!.addSource('area', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [puntos] } } });
            m!.addLayer({ id: 'area-relleno', type: 'fill', source: 'area', paint: { 'fill-color': color, 'fill-opacity': 0.22 } });
            m!.addLayer({ id: 'area-borde', type: 'line', source: 'area', paint: { 'line-color': color, 'line-width': 2 } });
          });
        }
        let conEstilo = false;
        m.once('style.load', () => {
          conEstilo = true;
        });
        m.on('error', (e) => {
          console.warn('[mapa]', e.error?.message ?? e);
          if (!conEstilo) setError(true);
        });
      } catch (e) {
        console.warn('[mapa] no se pudo iniciar', e);
        if (!cancelado) setError(true);
      }
    })();
    return () => {
      cancelado = true;
      m?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el estilo se fija al crear el mapa
  }, [clave, lat, lon, exacta]);

  return (
    <div className="mapa-ficha">
      <div ref={caja} className="mapa-lienzo" role="region" aria-label={exacta ? 'Mapa con la ubicación de la propiedad' : 'Mapa con el área aproximada de la propiedad'} />
      {error && <p className="mapa-aviso">No pudimos cargar el mapa.</p>}
    </div>
  );
}
