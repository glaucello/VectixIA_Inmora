import { EnConstruccion } from '@/components/EnConstruccion';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Personas' };

export default async function Pagina() {
  await requerirSesionPagina('personas.ver');
  return <EnConstruccion titulo="Personas" fase={2} descripcion="Interesados, propietarios y colegas, con su historial y el consentimiento para usar sus datos." />;
}
