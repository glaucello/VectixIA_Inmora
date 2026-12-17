import { redirect } from 'next/navigation';
import { cuentaPortalActual } from '@/server/portal-http';

export default async function Portal() {
  redirect((await cuentaPortalActual()) ? '/mi-cuenta' : '/portal/ingresar');
}
