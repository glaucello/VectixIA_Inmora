'use client';

import { useState } from 'react';
import { post } from '@/lib/api';

export function BotonSalir({ className, children = 'Cerrar sesión' }: { className?: string; children?: React.ReactNode }) {
  const [saliendo, setSaliendo] = useState(false);
  async function salir() {
    setSaliendo(true);
    try {
      await post('/api/v1/auth/salir', undefined, { sinRenovar: true });
    } finally {
      // Recarga completa a propósito: descarta la caché del cliente de la sesión anterior.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/login');
    }
  }
  return (
    <button type="button" className={className} onClick={salir} disabled={saliendo}>
      {saliendo ? 'Cerrando sesión…' : children}
    </button>
  );
}
