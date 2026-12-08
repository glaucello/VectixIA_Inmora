import type { Metadata } from 'next';
import { RespuestaVisita } from '@/components/portal/RespuestaVisita';
import { verPorEnlace } from '@/server/servicios/visitas';
import { temaDelSitio } from '@/server/servicios/tema';

// Enlace personal: no se indexa ni se comparte la vista previa.
export const metadata: Metadata = { title: 'Tu visita', robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

/** El interesado ve su visita y avisa si va o no (sin cuenta, con el enlace del correo). */
export default async function PaginaVisita({ params }: Props) {
  const { token } = await params;
  const [v, tema] = await Promise.all([verPorEnlace(token), temaDelSitio()]);
  return (
    <div className="pagina-enlace">
      {v ? (
        <RespuestaVisita token={token} inicial={v} inmobiliaria={tema.nombreComercial} />
      ) : (
        <section className="caja-enlace">
          <h1>El enlace no es válido</h1>
          <p>Puede que la visita se haya reprogramado (en ese caso te mandamos un enlace nuevo) o que el enlace haya vencido. Si tenés dudas, comunicate con {tema.nombreComercial}.</p>
        </section>
      )}
    </div>
  );
}
