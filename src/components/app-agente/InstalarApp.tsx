'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// El navegador ofrece la instalación una sola vez y puede ser antes de que se vea este aviso: se guarda acá.
let pendiente: EventoInstalar | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

const MODO_APP = '(display-mode: standalone)';
const suscribirModo = (f: () => void) => {
  const m = window.matchMedia(MODO_APP);
  m.addEventListener('change', f);
  return () => m.removeEventListener('change', f);
};
const esApp = () => window.matchMedia(MODO_APP).matches || (navigator as { standalone?: boolean }).standalone === true;

/** Registra el service worker y guarda el ofrecimiento de instalación del navegador. No muestra nada. */
export function RegistrarApp() {
  useEffect(() => {
    const guardar = (e: Event) => {
      e.preventDefault();
      pendiente = e as EventoInstalar;
      avisar();
    };
    const instalada = () => {
      pendiente = null;
      avisar();
    };
    window.addEventListener('beforeinstallprompt', guardar);
    window.addEventListener('appinstalled', instalada);
    // Sin HTTPS (salvo localhost) el navegador no lo admite: el panel funciona igual.
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    return () => {
      window.removeEventListener('beforeinstallprompt', guardar);
      window.removeEventListener('appinstalled', instalada);
    };
  }, []);
  return null;
}

/** Cómo tener la app en la pantalla de inicio. No aparece si ya se está usando instalada. */
export function InstalarApp({ nombre }: { nombre: string }) {
  const instalada = useSyncExternalStore(suscribirModo, esApp, () => true);
  const evento = useSyncExternalStore(suscribir, () => pendiente, () => null);
  const [lista, setLista] = useState(false);
  if (instalada) return null;
  const instalar = async () => {
    if (!evento) return;
    await evento.prompt();
    if ((await evento.userChoice).outcome === 'accepted') setLista(true);
    pendiente = null;
    avisar();
  };
  return (
    <section className="card instalar" aria-labelledby="h-instalar">
      <h2 id="h-instalar">Tené {nombre} en tu celular</h2>
      {lista ? (
        <p role="status">Listo. Buscá el ícono en la pantalla de inicio.</p>
      ) : evento ? (
        <>
          <p>Se abre directo en tu día, sin la barra del navegador.</p>
          <button type="button" className="btn dk" onClick={() => void instalar()}>
            Instalar la app
          </button>
        </>
      ) : (
        <ul>
          <li>
            <b>En iPhone:</b> tocá Compartir y después “Agregar a inicio”.
          </li>
          <li>
            <b>En Android:</b> abrí el menú ⋮ del navegador y tocá “Instalar app” o “Agregar a la pantalla principal”.
          </li>
        </ul>
      )}
    </section>
  );
}
