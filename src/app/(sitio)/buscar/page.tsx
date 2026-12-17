import type { Metadata } from 'next';
import { Busqueda } from '@/components/portal/Busqueda';
import { aQuery, filtrosDeQuery } from '@/dominio/portal-busqueda';
import { NOMBRE_OPERACION } from '@/dominio/propiedades';
import { describir } from '@/server/servicios/cuenta-buscador';
import { buscar, claveMapa, nombreUbicacion, opcionesFiltros } from '@/server/servicios/portal-busqueda';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** "Departamentos en venta en Palermo, CABA" (o lo que corresponda a los filtros). */
async function tituloDe(sp: Props['searchParams']) {
  const f = filtrosDeQuery(await sp);
  const [{ tipos }, lugar] = await Promise.all([opcionesFiltros(), f.ubicacion ? nombreUbicacion(f.ubicacion) : null]);
  const tipo = tipos.find((t) => t.slug === f.tipo)?.nombre;
  const op = f.operacion ? NOMBRE_OPERACION[f.operacion].toLowerCase() : 'venta y alquiler';
  return { f, lugar, titulo: `${tipo ?? 'Propiedades'} en ${op}${lugar ? ` en ${lugar}` : ''}` };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { f, titulo } = await tituloDe(searchParams);
  // Canónica sin página, orden ni zona del mapa: la misma búsqueda es una sola URL para los buscadores.
  const { pagina: _p, orden: _o, zona: _z, ...base } = f;
  return { title: titulo, alternates: { canonical: `/buscar${aQuery(base)}` } };
}

export default async function Buscar({ searchParams }: Props) {
  const { f, lugar, titulo } = await tituloDe(searchParams);
  const [r, opciones, descripcion] = await Promise.all([buscar(f), opcionesFiltros(), describir(f)]);
  return (
    <div className="pagina-busqueda">
      <h1>{titulo}</h1>
      <Busqueda
        filtros={f}
        ubicacion={f.ubicacion && lugar ? { id: f.ubicacion, ruta: lugar } : null}
        tarjetas={r.filas}
        total={r.total}
        pagina={r.pagina}
        paginas={r.paginas}
        tipos={opciones.tipos}
        amenities={opciones.amenities}
        claveMapa={claveMapa()}
        descripcion={descripcion}
      />
    </div>
  );
}
