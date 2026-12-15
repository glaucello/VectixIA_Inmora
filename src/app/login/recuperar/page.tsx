import { temaDelSitio, urlLogo } from '@/server/servicios/tema';
import { PedirRecuperacion } from '../RecuperarClave';

export const metadata = { title: 'Recuperar contraseña' };

export default async function Pagina() {
  const tema = await temaDelSitio();
  return (
    <div className="acceso">
      <PedirRecuperacion logo={urlLogo(tema, 'horizontal')} marca={tema.nombreComercial} />
    </div>
  );
}
