import { redirect } from 'next/navigation';
import { cuentaPortalActual } from '@/server/portal-http';
import { Salir } from '../Formularios';

export const metadata = { title: 'Mi cuenta' };

export default async function MiCuenta({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const cuenta = await cuentaPortalActual();
  if (!cuenta) redirect('/portal/ingresar');
  const q = await searchParams;
  return (
    <>
      <h1>Hola, {cuenta.nombre}</h1>
      {q.bienvenida && <p className="aviso-ok" role="status">Listo: confirmaste tu correo y tu cuenta ya está activa.</p>}
      {q.clave && <p className="aviso-ok" role="status">Listo: guardamos tu contraseña nueva y cerramos las demás sesiones.</p>}
      <dl className="datos">
        <dt>Correo</dt>
        <dd>{cuenta.email}</dd>
      </dl>
      <p className="note">Muy pronto vas a poder guardar búsquedas y propiedades desde acá.</p>
      <Salir />
    </>
  );
}
