import type { Metadata } from 'next';
import { Seleccion } from '@/components/portal/Seleccion';
import { abrir } from '@/server/servicios/enviadas';
import { temaDelSitio } from '@/server/servicios/tema';

export const metadata: Metadata = { title: 'Propiedades para vos', robots: { index: false, follow: false } };

// La primera apertura queda registrada: la página se arma en cada pedido.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ token: string }> };

/** Selección de propiedades que un asesor le mandó a un interesado. */
export default async function PaginaSeleccion({ params }: Props) {
  const { token } = await params;
  const [s, tema] = await Promise.all([abrir(token), temaDelSitio()]);
  if (!s) {
    return (
      <div className="pagina-enlace">
        <section className="caja-enlace">
          <h1>El enlace venció</h1>
          <p>Las selecciones de propiedades están disponibles por un tiempo. Pedile a tu asesor de {tema.nombreComercial} que te mande una nueva, o mirá todas las propiedades en el buscador.</p>
          <p>
            <a className="btn p" href="/buscar">
              Ver propiedades
            </a>
          </p>
        </section>
      </div>
    );
  }
  return <Seleccion token={token} s={s} />;
}
