import { PaginaTablero } from '../_crm/PaginaTablero';

export const metadata = { title: 'Embudo de captación' };

// Propietarios que quieren vender o alquilar, de la tasación a la publicación (boceto "Embudo de captación").
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PaginaTablero embudo="captacion" searchParams={await searchParams} />;
}
