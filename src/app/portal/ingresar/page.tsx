import { destinoSeguro, googleDisponible } from '@/server/servicios/google';
import { Ingresar } from '../Formularios';

export const metadata = { title: 'Ingresar' };

type Props = { searchParams: Promise<{ google?: string; siguiente?: string }> };

export default async function Pagina({ searchParams }: Props) {
  const { google, siguiente } = await searchParams;
  // A dónde vuelve después de ingresar (p. ej. la búsqueda donde tocó "Crear alerta"); solo direcciones propias.
  return <Ingresar conGoogle={googleDisponible()} errorGoogle={google && /^[a-z_]{1,40}$/.test(google) ? google : null} siguiente={destinoSeguro(siguiente)} />;
}
