import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Salir } from '@/app/portal/Formularios';
import { MisAlertas } from '@/components/portal/MisAlertas';
import { MisFavoritos } from '@/components/portal/MisFavoritos';
import { cuentaPortalActual } from '@/server/portal-http';
import { misAlertas, misFavoritos } from '@/server/servicios/cuenta-buscador';

export const metadata: Metadata = { title: 'Mi cuenta', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

/** Cuenta del buscador: propiedades guardadas, comparador, alertas por correo y datos. */
export default async function MiCuenta({ searchParams }: Props) {
  const cuenta = await cuentaPortalActual();
  if (!cuenta) redirect('/portal/ingresar?siguiente=/mi-cuenta');
  const [q, favoritos, alertas] = await Promise.all([searchParams, misFavoritos(cuenta), misAlertas(cuenta)]);
  return (
    <div className="mi-cuenta">
      <h1>Hola, {cuenta.nombre.split(' ')[0] || cuenta.nombre}</h1>
      {q.bienvenida && (
        <p className="aviso-ok" role="status">
          Listo: confirmaste tu correo y tu cuenta ya está activa.
        </p>
      )}
      {q.clave && (
        <p className="aviso-ok" role="status">
          Listo: guardamos tu contraseña nueva y cerramos las demás sesiones.
        </p>
      )}
      <section className="card" id="favoritos" aria-labelledby="h-favoritos">
        <h2 id="h-favoritos">Propiedades guardadas{favoritos.length ? ` (${favoritos.length})` : ''}</h2>
        <MisFavoritos favoritos={favoritos} />
      </section>
      <section className="card" id="alertas" aria-labelledby="h-alertas">
        <h2 id="h-alertas">Alertas por correo{alertas.length ? ` (${alertas.length})` : ''}</h2>
        <MisAlertas alertas={alertas} />
      </section>
      <section className="card" aria-labelledby="h-datos">
        <h2 id="h-datos">Tus datos</h2>
        <dl className="datos">
          <div>
            <dt>Correo</dt>
            <dd>{cuenta.email}</dd>
          </div>
        </dl>
        <p className="note">Las alertas llegan a este correo.</p>
        <Salir />
      </section>
    </div>
  );
}
