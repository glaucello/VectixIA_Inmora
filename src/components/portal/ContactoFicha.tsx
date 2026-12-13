'use client';

import { useEffect } from 'react';

type TipoEvento = 'vista_ficha' | 'clic_whatsapp' | 'clic_telefono' | 'compartir';

// Vistas ya enviadas en esta carga de la página (React puede montar el efecto dos veces).
const vistas = new Set<number>();

/** Evento anónimo para las estadísticas de la propiedad. Si falla, no molesta a nadie. */
function evento(tipo: TipoEvento, propiedadId: number) {
  if (tipo === 'vista_ficha') {
    if (vistas.has(propiedadId)) return;
    vistas.add(propiedadId);
  }
  const origen = new URLSearchParams(location.search).get('utm_source') ?? (document.referrer ? new URL(document.referrer).hostname : null);
  void fetch('/api/v1/portal/eventos', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tipo, propiedadId, origen: origen && origen !== location.hostname ? origen.slice(0, 60) : null }),
    keepalive: true,
  }).catch(() => {});
}

/** Botones de contacto de la ficha (WhatsApp con el código prellenado, teléfono, correo) y registro de la vista. */
export function ContactoFicha({ propiedadId, whatsapp, telefono, email, asunto }: { propiedadId: number; whatsapp: string | null; telefono: string | null; email: string | null; asunto: string }) {
  useEffect(() => evento('vista_ficha', propiedadId), [propiedadId]);
  // Sin datos de contacto cargados queda el formulario de consulta.
  if (!whatsapp && !telefono && !email) return null;
  return (
    <div className="contacto-botones">
      {whatsapp && (
        <a className="btn wa" href={whatsapp} target="_blank" rel="noopener" onClick={() => evento('clic_whatsapp', propiedadId)}>
          Consultar por WhatsApp
        </a>
      )}
      {telefono && (
        <a className="btn" href={`tel:${telefono.replace(/[^\d+]/g, '')}`} onClick={() => evento('clic_telefono', propiedadId)}>
          Llamar al {telefono}
        </a>
      )}
      {email && (
        <a className="btn" href={`mailto:${email}?subject=${encodeURIComponent(asunto)}`}>
          Escribir un correo
        </a>
      )}
    </div>
  );
}
