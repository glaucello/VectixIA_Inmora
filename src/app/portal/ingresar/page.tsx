import { googleDisponible } from '@/server/servicios/google';
import { Ingresar } from '../Formularios';

export const metadata = { title: 'Ingresar' };

type Props = { searchParams: Promise<{ google?: string }> };

export default async function Pagina({ searchParams }: Props) {
  const { google } = await searchParams;
  return <Ingresar conGoogle={googleDisponible()} errorGoogle={google && /^[a-z_]{1,40}$/.test(google) ? google : null} />;
}
