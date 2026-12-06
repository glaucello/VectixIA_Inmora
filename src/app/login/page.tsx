import { redirect } from 'next/navigation';
import { inicioPara } from '@/server/servicios/permisos';
import { sesionActual } from '@/server/servicios/sesion';
import { temaDelSitio, urlLogo } from '@/server/servicios/tema';
import { FlujoAcceso } from './FlujoAcceso';

export const metadata = { title: 'Iniciar sesión' };

export default async function Login() {
  const u = await sesionActual();
  if (u) redirect(inicioPara(u));
  const tema = await temaDelSitio();
  return (
    <div className="acceso">
      <FlujoAcceso logo={urlLogo(tema, 'horizontal')} marca={tema.nombreComercial} />
    </div>
  );
}
