import { notFound } from 'next/navigation';
import { DetalleTasacion } from '@/components/tasaciones/DetalleTasacion';
import { ErrorApp } from '@/server/servicios/errores';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { candidatos, detalle, duracionPorDefecto, tasadores } from '@/server/servicios/tasaciones';

async function cargar(idTexto: string) {
  const u = await requerirSesionPagina('tasaciones.gestionar');
  if (!/^\d{1,10}$/.test(idTexto)) notFound();
  try {
    const t = await detalle(u, Number(idTexto));
    return { u, t };
  } catch (e) {
    // Fuera del alcance responde igual que si no existiera.
    if (e instanceof ErrorApp && (e.estado === 404 || e.estado === 403)) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await cargar((await params).id);
  return { title: `Tasación ${t.propiedad.codigo}` };
}

// Tasación: comparables, cálculo por m² (ACM), valores, conclusiones y el informe en PDF.
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { u, t } = await cargar((await params).id);
  const [sugeridos, equipo, duracion] = await Promise.all([t.puede.editar ? candidatos(u, t.id) : Promise.resolve([]), tasadores(), duracionPorDefecto()]);
  return <DetalleTasacion t={t} candidatos={sugeridos} tasadores={equipo} duracionMin={duracion} usuarioId={u.id} />;
}
