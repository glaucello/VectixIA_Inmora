import { EditorAsignacion } from '@/components/crm/EditorAsignacion';
import { configuracion } from '@/server/servicios/asignacion';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Asignación y plazos' };

// Configuración del CRM: quién recibe cada consulta y en cuánto tiempo hay que responder.
export default async function Pagina() {
  const u = await requerirSesionPagina('crm.reglas');
  return <EditorAsignacion c={await configuracion(u)} />;
}
