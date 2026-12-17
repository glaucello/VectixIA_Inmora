import type { Metadata } from 'next';
import Link from 'next/link';
import { FormularioConsulta } from '@/components/portal/FormularioConsulta';
import { tiposParaTasar } from '@/server/servicios/consultas-portal';
import { temaDelSitio } from '@/server/servicios/tema';

export async function generateMetadata(): Promise<Metadata> {
  const t = await temaDelSitio();
  return {
    title: 'Tasá tu propiedad',
    description: `¿Querés vender o alquilar? ${t.nombreComercial} tasa tu propiedad y te asesora sin compromiso.`,
    alternates: { canonical: '/tasar' },
  };
}

// "Tasá tu propiedad": el pedido entra al embudo de captación del CRM.
export default async function Tasar() {
  const [tema, tipos] = await Promise.all([temaDelSitio(), tiposParaTasar()]);
  return (
    <div className="pagina-tasar">
      <div className="tasar-txt">
        <h1>Tasá tu propiedad</h1>
        <p>¿Pensás vender o poner en alquiler? Dejanos los datos y alguien de {tema.nombreComercial} te contacta para coordinar la visita y darte un valor de mercado, sin compromiso.</p>
        <ul className="tasar-lista">
          <li>Valor según operaciones reales de la zona.</li>
          <li>Fotos, publicación y difusión a cargo nuestro.</li>
          <li>Te acompañamos hasta la firma.</li>
        </ul>
        <p className="note">
          ¿Preferís cargarla vos? <Link href="/publicar">Publicá tu propiedad</Link> desde tu cuenta y seguí cuántos la miran.
        </p>
      </div>
      <section className="caja-tasar" aria-label="Pedir tasación">
        <FormularioConsulta tipos={tipos} />
      </section>
    </div>
  );
}
