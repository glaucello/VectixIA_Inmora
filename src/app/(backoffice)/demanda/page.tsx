import { EnConstruccion } from '@/components/EnConstruccion';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Embudo de demanda' };

export default async function Pagina() {
  await requerirSesionPagina('oportunidades.ver');
  return <EnConstruccion titulo="Embudo de demanda" fase={2} descripcion="Interesados por etapa, con el tiempo de primera respuesta, propiedades enviadas y devolución de visitas." />;
}
