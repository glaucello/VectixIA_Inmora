import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_MFA } from '@/server/seguridad/cookies';
import { inicioPara } from '@/server/servicios/permisos';
import { sesionActual } from '@/server/servicios/sesion';
import { temaDelSitio, urlLogo } from '@/server/servicios/tema';
import { type Continuar, FlujoAcceso } from './FlujoAcceso';

const PASOS: readonly Continuar[] = ['cambiar-clave', 'mfa', 'alta-mfa'];

export const metadata = { title: 'Iniciar sesión' };

export default async function Login({ searchParams }: { searchParams: Promise<{ continuar?: string }> }) {
  const u = await sesionActual();
  if (u) redirect(inicioPara(u));
  const tema = await temaDelSitio();
  // Viene del ingreso del portal con la contraseña ya aceptada: sigue en el paso indicado si el ingreso está en curso.
  const pedido = (await searchParams).continuar;
  const continuar = PASOS.find((x) => x === pedido) && (await cookies()).has(COOKIE_MFA) ? (pedido as Continuar) : undefined;
  return (
    <div className="acceso">
      <FlujoAcceso logo={urlLogo(tema, 'horizontal')} marca={tema.nombreComercial} continuar={continuar} />
    </div>
  );
}
