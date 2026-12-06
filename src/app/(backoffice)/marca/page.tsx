import { headers } from 'next/headers';
import { IdentidadMarca } from '@/components/marca/IdentidadMarca';
import { cssFuentes } from '@/dominio/tema';
import { ErrorApp } from '@/server/servicios/errores';
import { detalleManual, fuentesDisponibles, listarManuales } from '@/server/servicios/marca';
import { tienePermiso } from '@/server/servicios/permisos';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Identidad de marca' };

// Configuración → Identidad de marca: manuales guardados, uno aplicado, y el editor con vista previa.
export default async function Pagina({ searchParams }: { searchParams: Promise<{ manual?: string }> }) {
  const u = await requerirSesionPagina('marca.editar');
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const [manuales, fuentes, { manual }] = await Promise.all([listarManuales(u), fuentesDisponibles(u), searchParams]);

  // Sin ?manual se edita el aplicado (o el primero, si todavía no hay ninguno aplicado).
  const pedido = manual && /^\d{1,15}$/.test(manual) ? Number(manual) : null;
  const id = pedido ?? (manuales.find((m) => m.aplicado) ?? manuales.find((m) => !m.archivado))?.id ?? null;
  let detalle = null;
  if (id !== null) {
    try {
      detalle = await detalleManual(u, id);
    } catch (e) {
      if (!(e instanceof ErrorApp && e.estado === 404)) throw e;
    }
  }
  // Clave del editor: cambia al guardar, publicar o cambiar de manual, y así el formulario se reinicia.
  const clave = detalle
    ? [detalle.manual.id, detalle.version, detalle.estado, ...detalle.historial.map((v) => v.actualizadoEn).sort().slice(-1)].join(':')
    : 'ninguno';

  return (
    <>
      {/* Todas las fuentes del catálogo, para que la vista previa muestre la que se elija. */}
      <style nonce={nonce} dangerouslySetInnerHTML={{ __html: cssFuentes(fuentes) }} />
      <IdentidadMarca
        key={clave}
        manuales={manuales}
        detalle={detalle}
        pedidoNoEncontrado={pedido !== null && !detalle}
        fuentes={fuentes.map((f) => ({ clave: f.clave, nombre: f.nombre }))}
        puedePublicar={tienePermiso(u, 'marca.publicar')}
      />
    </>
  );
}
