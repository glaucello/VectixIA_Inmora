import { temaDelSitio, urlLogo } from '@/server/servicios/tema';
import { NuevaClave } from '../../RecuperarClave';

export const metadata = { title: 'Contraseña nueva' };

export default async function Pagina() {
  const tema = await temaDelSitio();
  return (
    <div className="acceso">
      <NuevaClave logo={urlLogo(tema, 'horizontal')} marca={tema.nombreComercial} />
    </div>
  );
}
