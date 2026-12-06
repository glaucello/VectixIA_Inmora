import Link from 'next/link';
import { EstadoChip } from '@/components/EstadoChip';
import { inicioPara } from '@/server/servicios/permisos';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Sin permiso' };

export default async function SinPermiso() {
  const u = await requerirSesionPagina();
  return (
    <div className="acceso">
      <section className="card">
        <EstadoChip tipo="atencion">Acceso restringido</EstadoChip>
        <h1>Tus roles no tienen acceso a esta sección</h1>
        <p className="note">Si necesitás verla, pedile al administrador que revise tus roles.</p>
        <Link className="btn dk" href={inicioPara(u)}>
          Volver al inicio
        </Link>
      </section>
    </div>
  );
}
