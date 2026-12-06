import { CambiarClave } from '@/components/cuenta/CambiarClave';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Mi cuenta' };

export default async function Cuenta() {
  const u = await requerirSesionPagina();
  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Mi cuenta</h1>
          <p className="note">Tus datos de acceso</p>
        </div>
      </div>
      <div className="g2">
        <section className="card">
          <header>
            <h2>Datos</h2>
          </header>
          <dl className="dl">
            <dt>Nombre</dt>
            <dd>{u.nombre}</dd>
            <dt>Correo</dt>
            <dd>{u.email}</dd>
            <dt>{u.roles.length > 1 ? 'Roles' : 'Rol'}</dt>
            <dd>{u.roles.join(', ') || 'Sin rol'}</dd>
            <dt>Verificación en dos pasos</dt>
            <dd>Activa. Si perdés el dispositivo, usá un código de recuperación o pedile al administrador que restablezca tu acceso.</dd>
          </dl>
        </section>
        <CambiarClave />
      </div>
    </>
  );
}
