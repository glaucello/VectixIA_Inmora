import { notFound } from 'next/navigation';
import { Ficha360 } from '@/components/crm/Ficha360';
import { nombreCompleto } from '@/dominio/crm';
import { alcanceDe } from '@/dominio/permisos';
import { ErrorApp } from '@/server/servicios/errores';
import { ficha } from '@/server/servicios/personas';
import { requerirSesionPagina } from '@/server/servicios/sesion';

async function cargar(idTexto: string) {
  const u = await requerirSesionPagina('personas.ver');
  if (!/^\d{1,10}$/.test(idTexto)) notFound();
  try {
    return { u, f: await ficha(u, Number(idTexto)) };
  } catch (e) {
    // Fuera del alcance responde igual que si no existiera.
    if (e instanceof ErrorApp && (e.estado === 404 || e.estado === 403)) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { f } = await cargar((await params).id);
  return { title: nombreCompleto(f.persona) };
}

// Ficha 360: datos, oportunidades de los dos embudos, línea de tiempo, tareas y consultas.
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { u, f } = await cargar((await params).id);
  return <Ficha360 f={f} usuarioId={u.id} puedeAsignarPersona={alcanceDe(u, 'personas.editar') !== null && alcanceDe(u, 'personas.editar') !== 'propios'} />;
}
