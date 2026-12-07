import { Maestros, type Pestana } from '@/components/maestros/Maestros';
import * as cotizaciones from '@/server/servicios/cotizaciones';
import * as maestros from '@/server/servicios/maestros';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import * as ubicaciones from '@/server/servicios/ubicaciones';

export const metadata = { title: 'Maestros y dólar' };

const PESTANAS: Pestana[] = ['tipos', 'amenities', 'motivos', 'ubicaciones', 'dolar'];

// Configuración → Maestros: tipos de propiedad, características, motivos, ubicaciones y dólar MEP.
export default async function Pagina({ searchParams }: { searchParams: Promise<{ pestana?: string }> }) {
  await requerirSesionPagina('maestros.editar');
  const [datos, provincias, dolar, { pestana }] = await Promise.all([maestros.leer(), ubicaciones.hijos(null), cotizaciones.resumen(), searchParams]);
  const inicial = PESTANAS.includes(pestana as Pestana) ? (pestana as Pestana) : 'tipos';
  return <Maestros inicial={inicial} maestros={datos} provincias={provincias} dolar={dolar} />;
}
