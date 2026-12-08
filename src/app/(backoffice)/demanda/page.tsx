import { PaginaTablero } from '../_crm/PaginaTablero';

export const metadata = { title: 'Embudo de demanda' };

// Compradores e inquilinos por etapa, con el plazo de primera respuesta (boceto "Embudo de demanda").
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PaginaTablero embudo="demanda" searchParams={await searchParams} />;
}
