import { headers } from 'next/headers';
import { CorreoSaliente } from '@/components/crm/CorreoSaliente';
import { Integraciones } from '@/components/crm/Integraciones';
import { config } from '@/server/config';
import { obtenerSmtp } from '@/server/servicios/correo-saliente';
import { listarTokens } from '@/server/servicios/entrada';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Integraciones' };

// Correo saliente (SMTP) y tokens de la API de entrada (n8n, Zernio u otro sistema que reciba los mensajes de WhatsApp).
export default async function Pagina() {
  const u = await requerirSesionPagina('integraciones.gestionar');
  const h = await headers();
  const host = h.get('host') ?? 'localhost:3000';
  const base = config().APP_URL?.replace(/\/$/, '') ?? `${h.get('x-forwarded-proto') ?? 'http'}://${host}`;
  const [tokens, smtp] = await Promise.all([listarTokens(u), obtenerSmtp(u)]);
  return <Integraciones tokens={tokens} base={base} correo={<CorreoSaliente inicial={smtp} emailUsuario={u.email} />} />;
}
