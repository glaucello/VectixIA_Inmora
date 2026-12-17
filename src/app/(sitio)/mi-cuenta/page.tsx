import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Salir } from '@/app/portal/Formularios';
import { MisAlertas } from '@/components/portal/MisAlertas';
import { MisFavoritos } from '@/components/portal/MisFavoritos';
import { MisPropiedades } from '@/components/portal/MisPropiedades';
import { cuentaPortalActual } from '@/server/portal-http';
import { misAlertas, misFavoritos } from '@/server/servicios/cuenta-buscador';
import { misPropiedades } from '@/server/servicios/propietarios';

export const metadata: Metadata = { title: 'Mi cuenta', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

/** Cuenta del sitio: las propiedades del dueño, las guardadas, comparador, alertas por correo y datos. */
export default async function MiCuenta({ searchParams }: Props) {
  const cuenta = await cuentaPortalActual();
  if (!cuenta) redirect('/portal/ingresar?siguiente=/mi-cuenta');
  const [q, favoritos, alertas, propias] = await Promise.all([searchParams, misFavoritos(cuenta), misAlertas(cuenta), misPropiedades(cuenta)]);
  return (
    <div className="mi-cuenta">
      <h1>Hola, {cuenta.nombre.split(' ')[0] || cuenta.nombre}</h1>
      {q.bienvenida && (
        <p className="aviso-ok" role="status">
          {q.bienvenida === 'propietario' ? 'Listo: ya podés seguir tus propiedades desde acá.' : 'Listo: confirmaste tu correo y tu cuenta ya está activa.'}
        </p>
      )}
      {q.publicada && (
        <p className="aviso-ok" role="status">
          Recibimos tu propiedad {q.publicada.slice(0, 12)}. La revisamos y te avisamos por correo cuando esté publicada.
        </p>
      )}
      {propias.length > 0 && (
        <section className="card" id="propiedades" aria-labelledby="h-propiedades">
          <div className="bar" style={{ margin: 0 }}>
            <h2 id="h-propiedades">Tus propiedades</h2>
            <Link href="/publicar" className="btn sm">
              Publicar otra
            </Link>
          </div>
          <MisPropiedades propiedades={propias} />
        </section>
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
      {propias.length === 0 && (
        <section className="card publicar-cta" aria-labelledby="h-publicar">
          <h2 id="h-publicar">¿Querés vender o alquilar tu propiedad?</h2>
          <p>Cargala en cinco pasos. La revisamos, coordinamos las fotos y la publicamos; después seguís desde acá cuántas personas la miran y consultan.</p>
          <Link href="/publicar" className="btn">
            Publicar mi propiedad
          </Link>
        </section>
      )}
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
