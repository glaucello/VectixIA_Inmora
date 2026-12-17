import { redirect } from 'next/navigation';

// "Mi cuenta" pasó al sitio (con su cabecera y el buscador a mano). Esta dirección queda por los
// enlaces y correos ya enviados: redirige conservando los avisos (?bienvenida, ?clave).
export default async function MiCuentaAnterior({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = new URLSearchParams(Object.entries(await searchParams).filter((e): e is [string, string] => typeof e[1] === 'string'));
  const s = q.toString();
  redirect(`/mi-cuenta${s ? `?${s}` : ''}`);
}
