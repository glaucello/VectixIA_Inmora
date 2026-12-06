import { EnConstruccion } from '@/components/EnConstruccion';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Agenda' };

export default async function Pagina() {
  await requerirSesionPagina('visitas.gestionar');
  return <EnConstruccion titulo="Agenda" fase={2} descripcion="Visitas, tasaciones y firmas de la semana, con vista por día, semana y mes." />;
}
