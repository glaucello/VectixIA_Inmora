import { EnConstruccion } from '@/components/EnConstruccion';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Propiedades' };

export default async function Pagina() {
  await requerirSesionPagina('propiedades.ver');
  return <EnConstruccion titulo="Propiedades" fase={2} descripcion="Cartera con estados, llaves, autorizaciones por vencer e importación desde Excel o CSV." />;
}
