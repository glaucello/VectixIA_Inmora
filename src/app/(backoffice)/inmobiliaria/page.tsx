import { DatosInmobiliaria } from '@/components/inmobiliaria/DatosInmobiliaria';
import { tienePermiso } from '@/dominio/permisos';
import { leer } from '@/server/servicios/inmobiliaria';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Datos de la inmobiliaria' };

// Contacto, datos legales y corredores: lo que figura en el portal, la ficha y los documentos.
export default async function Pagina() {
  const u = await requerirSesionPagina('configuracion.ver');
  return <DatosInmobiliaria {...await leer(u)} puedeEditar={tienePermiso(u, 'configuracion.editar')} />;
}
