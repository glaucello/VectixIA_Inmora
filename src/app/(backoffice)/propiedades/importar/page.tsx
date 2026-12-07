import Link from 'next/link';
import { Importador } from '@/components/propiedades/Importador';
import { ErrorApp } from '@/server/servicios/errores';
import { detalle, listar } from '@/server/servicios/importaciones';
import { tienePermiso } from '@/server/servicios/permisos';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Importar propiedades' };

// Inventario → Importar: subir la planilla, revisar fila por fila y recién ahí confirmar.
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const u = await requerirSesionPagina('propiedades.importar');
  const { id } = await searchParams;
  const n = typeof id === 'string' && /^\d{1,10}$/.test(id) ? Number(id) : null;
  const [historial, actual] = await Promise.all([
    listar(u),
    n
      ? detalle(u, n).catch((e: unknown) => {
          if (e instanceof ErrorApp && e.estado === 404) return null;
          throw e;
        })
      : null,
  ]);
  return (
    <>
      <div className="bar">
        <div>
          <p className="crumb">
            <Link href="/propiedades">Propiedades</Link> › Importar
          </p>
          <h1 className="pt">Importar propiedades</h1>
          <p className="note">Desde una planilla de Excel (.xlsx) o CSV. Primero se revisa; nada se crea hasta que confirmes.</p>
        </div>
      </div>
      <Importador historial={historial} actual={actual} puedePublicar={tienePermiso(u, 'propiedades.publicar')} />
    </>
  );
}
