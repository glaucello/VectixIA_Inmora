import type { Metadata } from 'next';
import Link from 'next/link';
import { AsistentePublicar } from '@/components/portal/AsistentePublicar';
import { cuentaPortalActual } from '@/server/portal-http';
import { opcionesAlta } from '@/server/servicios/propietarios';
import { temaDelSitio } from '@/server/servicios/tema';

export async function generateMetadata(): Promise<Metadata> {
  const t = await temaDelSitio();
  return {
    title: 'Publicá tu propiedad',
    description: `Cargá tu propiedad en ${t.nombreComercial} en cinco pasos. La revisamos, coordinamos las fotos y la publicamos.`,
    alternates: { canonical: '/publicar' },
  };
}

// Alta de propiedad por el dueño: hace falta su cuenta del sitio para seguirla después.
export default async function Publicar() {
  const [cuenta, tema] = await Promise.all([cuentaPortalActual(), temaDelSitio()]);
  return (
    <div className="pagina-publicar">
      <div className="publicar-txt">
        <h1>Publicá tu propiedad</h1>
        <p>Contanos qué querés hacer y cómo es. Alguien de {tema.nombreComercial} la revisa, coordina las fotos con vos y la publica. Desde tu cuenta ves cada día cuántas personas la miran y consultan.</p>
      </div>
      {cuenta ? (
        <AsistentePublicar opciones={await opcionesAlta()} />
      ) : (
        <section className="card stk publicar-ingreso" aria-labelledby="h-ingreso">
          <h2 id="h-ingreso">Primero, entrá a tu cuenta</h2>
          <p>Con tu cuenta del sitio seguís la propiedad después de publicarla: estado, visitas y consultas.</p>
          <div className="acciones">
            <Link className="btn p" href="/portal/ingresar?siguiente=/publicar">
              Ingresar
            </Link>
            <Link className="btn" href="/portal/registro">
              Crear mi cuenta
            </Link>
          </div>
          <p className="note">
            ¿Preferís que te llamemos? <Link href="/tasar">Pedí una tasación</Link> y te contactamos.
          </p>
        </section>
      )}
    </div>
  );
}
