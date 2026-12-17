// Íconos de línea del lienzo de pantallas. Decorativos: siempre acompañan un texto.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { tam?: number };

function Base({ tam = 22, children, strokeWidth = 1.75, ...rest }: P) {
  return (
    <svg
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconoPanel = (p: P) => (
  <Base {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </Base>
);

export const IconoClientes = (p: P) => (
  <Base {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
    <circle cx="17.5" cy="9" r="2.5" />
    <path d="M17 14.2c2.6.2 4.5 2 4.5 4.8" />
  </Base>
);

export const IconoProyectos = (p: P) => (
  <Base {...p}>
    <rect x="3" y="4" width="5" height="16" rx="1.5" />
    <rect x="10" y="4" width="5" height="10" rx="1.5" />
    <rect x="17" y="4" width="4" height="13" rx="1.5" />
  </Base>
);

export const IconoCotizador = (p: P) => (
  <Base {...p}>
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M14 3v5h5" />
    <path d="M9 13h7M9 17h5" />
  </Base>
);

/** Comprobante con borde dentado (Facturas). */
export const IconoFacturas = (p: P) => (
  <Base {...p}>
    <path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </Base>
);

export const IconoConfiguracion = (p: P) => (
  <Base {...p}>
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
    <circle cx="16" cy="7" r="2.2" />
    <circle cx="8" cy="17" r="2.2" />
  </Base>
);

// Íconos de estado (trazo más grueso, 14 px)
export const IconoTilde = (p: P) => (
  <Base tam={14} strokeWidth={2.2} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l2.7 2.7L16 9.5" />
  </Base>
);

export const IconoInfo = (p: P) => (
  <Base tam={14} strokeWidth={2.2} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8v.1" />
  </Base>
);

export const IconoAviso = (p: P) => (
  <Base tam={14} strokeWidth={2.2} {...p}>
    <path d="M12 4l9 16H3z" />
    <path d="M12 10v4M12 17.2v.1" />
  </Base>
);

export const IconoCruz = (p: P) => (
  <Base tam={14} strokeWidth={2.2} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9 9l6 6M15 9l-6 6" />
  </Base>
);

export const IconoPendiente = (p: P) => (
  <Base tam={14} strokeWidth={2.2} {...p}>
    <circle cx="12" cy="12" r="9" strokeDasharray="3 3" />
  </Base>
);

export const IconoReportes = (p: P) => (
  <Base {...p}>
    <path d="M3 3v18h18" />
    <path d="M7 15l4-4 3 3 6-7" />
    <path d="M16 7h4v4" />
  </Base>
);

// ---------- Íconos del backoffice de Inmora (mismos trazos que los bocetos aprobados, fase0/pantallas) ----------
const Trazo = ({ d, ...p }: P & { d: string }) => (
  <Base {...p}>
    <path d={d} />
  </Base>
);
export const IconoCasa = (p: P) => <Trazo {...p} d="M3 10.5 12 3l9 7.5M5 9v11h14V9M10 20v-6h4v6" />;
export const IconoEdificio = (p: P) => <Trazo {...p} d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3" />;
export const IconoEmbudo = (p: P) => <Trazo {...p} d="M3 4h18l-7 8.5V18l-4 2v-7.5z" />;
export const IconoLlave = (p: P) => <Trazo {...p} d="M10.6 13.4 4 20m3-3 2 2m4.5-6.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z" />;
export const IconoAgenda = (p: P) => <Trazo {...p} d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />;
export const IconoEtiqueta = (p: P) => <Trazo {...p} d="M3 12V3h9l9 9-9 9zM7.5 7.5h.01" />;
export const IconoPersonas = (p: P) => (
  <Trazo {...p} d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3" />
);
export const IconoEscudo = (p: P) => <Trazo {...p} d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6zM9 12l2 2 4-4" />;
export const IconoPaleta = (p: P) => (
  <Trazo {...p} d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.9 1.5-1.7 0-1.4 1-2.3 2.3-2.3H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9zM7.5 11h.01M10 7h.01M14.5 7h.01" />
);
/** Reparto de consultas: una entrada que se abre en tres. */
export const IconoReparto = (p: P) => <Trazo {...p} d="M4 12h6M10 12l4-6h6M10 12h10M10 12l4 6h6" />;
/** Integraciones: un enchufe. */
export const IconoEnchufe = (p: P) => <Trazo {...p} d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" />;

// ---------- App del agente ----------
/** Mi día: un sol. */
export const IconoHoy = (p: P) => <Trazo {...p} d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />;
export const IconoMas = (p: P) => <Trazo {...p} d="M4 6h16M4 12h16M4 18h16" />;
export const IconoCamara = (p: P) => <Trazo {...p} d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />;
export const IconoRuta = (p: P) => <Trazo {...p} d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />;
export const IconoTelefono = (p: P) => <Trazo {...p} d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" />;
export const IconoChat = (p: P) => <Trazo {...p} d="M4 20l1.3-4A8 8 0 1 1 8.5 19z" />;

// ---------- Cuenta del buscador (portal) ----------
export const IconoCorazon = (p: P) => <Trazo {...p} d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />;
export const IconoCampana = (p: P) => <Trazo {...p} d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />;
