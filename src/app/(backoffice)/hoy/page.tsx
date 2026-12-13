import { redirect } from 'next/navigation';
import { InstalarApp } from '@/components/app-agente/InstalarApp';
import { MiDia } from '@/components/app-agente/MiDia';
import { tienePermiso } from '@/dominio/permisos';
import { miDia } from '@/server/servicios/app-agente';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { temaDelSitio } from '@/server/servicios/tema';

export const metadata = { title: 'Mi día' };

// Inicio de la app instalada: lo que tiene a cargo la persona ese día (?dia=AAAA-MM-DD).
export default async function Pagina({ searchParams }: { searchParams: Promise<{ dia?: string | string[] }> }) {
  const u = await requerirSesionPagina();
  // Quien no hace visitas (p. ej., administración) también puede instalar la app: entra al panel.
  if (!tienePermiso(u, 'visitas.gestionar')) redirect('/panel');
  const { dia } = await searchParams;
  const [d, tema] = await Promise.all([miDia(u, typeof dia === 'string' ? dia : null), temaDelSitio()]);
  return (
    <div className="calle">
      <MiDia key={d.fecha} d={d} usuarioId={u.id} ahoraIso={new Date().toISOString()} />
      <InstalarApp nombre={tema.nombreComercial} />
    </div>
  );
}
