import Link from 'next/link';
import { FormPropiedad } from '@/components/propiedades/FormPropiedad';
import { alcanceDe, tienePermiso } from '@/server/servicios/permisos';
import { leer } from '@/server/servicios/maestros';
import { agentes } from '@/server/servicios/propiedades';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Nueva propiedad' };

export default async function Pagina() {
  const u = await requerirSesionPagina('propiedades.crear');
  const [maestros, equipo] = await Promise.all([leer(), agentes(u)]);
  return (
    <>
      <div className="bar">
        <div>
          <p className="crumb">
            <Link href="/propiedades">Propiedades</Link> › Nueva
          </p>
          <h1 className="pt">Nueva propiedad</h1>
          <p className="note">Queda como borrador. Las fotos se suman en la ficha, después de crearla.</p>
        </div>
      </div>
      <FormPropiedad
        propiedad={null}
        tipos={maestros.tipos}
        amenities={maestros.amenities}
        agentes={equipo}
        eligeCaptador={alcanceDe(u, 'propiedades.crear') !== 'propios'}
        puedePrecio
        puedePublicar={tienePermiso(u, 'propiedades.publicar')}
      />
    </>
  );
}
