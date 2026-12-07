/* eslint-disable @next/next/no-img-element -- logo PNG aprobado, se muestra tal cual */
import Link from 'next/link';
import { temaDelSitio, urlLogo } from '@/server/servicios/tema';

// Portal público (P-9): por ahora solo las pantallas de la cuenta. El buscador se suma en la Fase 2.
export default async function LayoutPortal({ children }: { children: React.ReactNode }) {
  const tema = await temaDelSitio();
  return (
    <div className="acceso portal">
      <section className="card">
        <Link href="/portal" className="logo-enlace">
          <img className="logo" src={urlLogo(tema, 'horizontal')} alt={tema.nombreComercial} />
        </Link>
        {children}
      </section>
    </div>
  );
}
