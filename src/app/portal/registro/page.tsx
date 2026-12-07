import { googleDisponible } from '@/server/servicios/google';
import { Registro } from '../Formularios';

export const metadata = { title: 'Crear cuenta' };

export default function Pagina() {
  return <Registro conGoogle={googleDisponible()} />;
}
