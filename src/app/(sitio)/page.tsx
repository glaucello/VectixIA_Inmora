import type { Metadata } from 'next';
import Link from 'next/link';
import { BuscadorInicio } from '@/components/portal/BuscadorInicio';
import { Tarjeta } from '@/components/portal/Tarjeta';
import { buscar, opcionesFiltros } from '@/server/servicios/portal-busqueda';
import { temaDelSitio } from '@/server/servicios/tema';

export async function generateMetadata(): Promise<Metadata> {
  const t = await temaDelSitio();
  return {
    title: { absolute: `${t.nombreComercial} · Propiedades en venta y alquiler` },
    description: t.eslogan ?? `Propiedades en venta y alquiler de ${t.nombreComercial}.`,
    alternates: { canonical: '/' },
  };
}

// Portada del portal: buscador, destacadas y lo último publicado.
export default async function Inicio() {
  const [tema, opciones, destacadas, recientes] = await Promise.all([temaDelSitio(), opcionesFiltros(), buscar({ destacadas: true }), buscar({})]);
  const ultimas = recientes.filas.filter((t) => !t.destacada).slice(0, 6);
  return (
    <>
      <section className="hero">
        <div className="hero-txt">
          <h1>{tema.eslogan ?? 'Encontrá tu próxima propiedad'}</h1>
          <p>
            {recientes.total > 0
              ? `${recientes.total.toLocaleString('es-AR')} ${recientes.total === 1 ? 'propiedad publicada' : 'propiedades publicadas'} por ${tema.nombreComercial}.`
              : `Propiedades en venta y alquiler de ${tema.nombreComercial}.`}
          </p>
          <BuscadorInicio tipos={opciones.tipos} />
        </div>
      </section>

      {destacadas.filas.length > 0 && (
        <section className="bloque" aria-labelledby="h-destacadas">
          <div className="fila-tit">
            <h2 id="h-destacadas">Destacadas</h2>
            {destacadas.total > 6 && <Link href="/buscar?dest=1">Ver todas las destacadas</Link>}
          </div>
          <ul className="grilla-tarjetas tres">
            {destacadas.filas.slice(0, 6).map((t, i) => (
              <li key={t.id}>
                <Tarjeta t={t} prioridad={i < 3} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {ultimas.length > 0 && (
        <section className="bloque" aria-labelledby="h-recientes">
          <div className="fila-tit">
            <h2 id="h-recientes">Recién publicadas</h2>
            <Link href="/buscar">Ver todas las propiedades</Link>
          </div>
          <ul className="grilla-tarjetas tres">
            {ultimas.map((t) => (
              <li key={t.id}>
                <Tarjeta t={t} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {recientes.total === 0 && (
        <section className="bloque">
          <div className="card vacio">
            <p>Todavía no hay propiedades publicadas. Volvé pronto.</p>
          </div>
        </section>
      )}
    </>
  );
}
