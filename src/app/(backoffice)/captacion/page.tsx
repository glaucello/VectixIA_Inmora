import { EnConstruccion } from '@/components/EnConstruccion';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Embudo de captación' };

export default async function Pagina() {
  await requerirSesionPagina('oportunidades.ver');
  return <EnConstruccion titulo="Embudo de captación" fase={2} descripcion="Del primer contacto con el propietario a la propiedad publicada, pasando por la tasación y la autorización." />;
}
