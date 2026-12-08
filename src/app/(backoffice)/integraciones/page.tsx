import { headers } from 'next/headers';
import { Integraciones } from '@/components/crm/Integraciones';
import { config } from '@/server/config';
import { listarTokens } from '@/server/servicios/entrada';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Integraciones' };

// Tokens de la API de entrada (n8n, Zernio u otro sistema que reciba los mensajes de WhatsApp).
export default async function Pagina() {
  const u = await requerirSesionPagina('integraciones.gestionar');
  const h = await headers();
  const host = h.get('host') ?? 'localhost:3000';
  const base = config().APP_URL?.replace(/\/$/, '') ?? `${h.get('x-forwarded-proto') ?? 'http'}://${host}`;
  return <Integraciones tokens={await listarTokens(u)} base={base} />;
}
