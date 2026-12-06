import { EnConstruccion } from '@/components/EnConstruccion';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Identidad de marca' };

export default async function Pagina() {
  await requerirSesionPagina('marca.editar');
  return <EnConstruccion titulo="Identidad de marca" fase={1} descripcion="Manuales de marca, logos, colores y fuentes, con vista previa y publicación." />;
}
