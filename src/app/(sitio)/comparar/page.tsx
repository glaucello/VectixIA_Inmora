/* eslint-disable @next/next/no-img-element -- fotos propias ya optimizadas (WebP a medida) */
import type { Metadata } from 'next';
import Link from 'next/link';
import { BotonFavorito } from '@/components/portal/BotonFavorito';
import { MAX_COMPARAR, precioM2 } from '@/dominio/cuenta-buscador';
import { urlMedio } from '@/dominio/medios';
import { expensasFicha, NOMBRE_ESTADO_PORTAL, type FichaPortal } from '@/dominio/portal-busqueda';
import { NOMBRE_OPERACION, precioTexto } from '@/dominio/propiedades';
import { comparar } from '@/server/servicios/cuenta-buscador';

export const metadata: Metadata = { title: 'Comparar propiedades', robots: { index: false } };

type Props = { searchParams: Promise<{ p?: string }> };

const m2 = (n: number | null) => (n ? `${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })} m²` : null);
const antiguedad = (f: FichaPortal) => (f.aEstrenar ? 'A estrenar' : f.antiguedad === null ? null : f.antiguedad === 0 ? 'Menos de 1 año' : `${f.antiguedad} años`);

/** Hasta 4 propiedades lado a lado. Pública: el enlace se puede compartir. */
export default async function Comparar({ searchParams }: Props) {
  const { p } = await searchParams;
  const fichas = await comparar((p ?? '').split(','));
  if (fichas.length < 2) {
    return (
      <div className="pagina-comparar">
        <h1>Comparar propiedades</h1>
        <div className="card vacio">
          <p>
            {fichas.length === 1
              ? 'Para comparar hacen falta al menos dos propiedades publicadas.'
              : 'No encontramos propiedades publicadas para comparar.'}{' '}
            Guardá las que te gusten con el corazón y elegí entre 2 y {MAX_COMPARAR} desde tu cuenta.
          </p>
          <div className="row">
            <Link href="/mi-cuenta#favoritos" className="btn p">
              Ir a mis guardadas
            </Link>
            <Link href="/buscar" className="btn">
              Buscar propiedades
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const porM2 = fichas.map(precioM2);
  // El precio por m² más bajo se marca solo si todas están en la misma moneda (si no, no se comparan).
  const monedas = new Set(porM2.filter(Boolean).map((x) => x!.moneda));
  const masBajo = monedas.size === 1 && porM2.filter(Boolean).length > 1 ? Math.min(...porM2.filter(Boolean).map((x) => x!.valor)) : null;

  const filas: [string, (f: FichaPortal, i: number) => React.ReactNode][] = [
    ['Precio', (f) => f.operaciones.map((o) => <div key={o.operacion}>{f.operaciones.length > 1 ? `${NOMBRE_OPERACION[o.operacion]}: ` : ''}{precioTexto(o)}</div>)],
    [
      'Precio por m²',
      (_f, i) => {
        const x = porM2[i];
        if (!x) return null;
        const texto = `${x.moneda === 'USD' ? 'USD' : '$'} ${x.valor.toLocaleString('es-AR')}`;
        return x.valor === masBajo ? (
          <>
            <b>{texto}</b> <span className="chip">El más bajo</span>
          </>
        ) : (
          texto
        );
      },
    ],
    ['Expensas', (f) => expensasFicha(f)?.replace(/^Expensas /, '')],
    ['Ubicación', (f) => f.ubicacion],
    ['Tipo', (f) => f.tipo],
    ['Superficie cubierta', (f) => m2(f.supCubierta)],
    ['Superficie total', (f) => m2(f.supTotal)],
    ['Ambientes', (f) => f.ambientes],
    ['Dormitorios', (f) => f.dormitorios],
    ['Baños', (f) => f.banos],
    ['Cocheras', (f) => f.cocheras],
    ['Antigüedad', antiguedad],
    ['Estado', (f) => NOMBRE_ESTADO_PORTAL[f.estado] ?? 'Disponible'],
  ];
  const amenities = [...new Set(fichas.flatMap((f) => f.amenities.map((a) => a.nombre)))].sort((a, b) => a.localeCompare(b, 'es'));

  return (
    <div className="pagina-comparar">
      <h1>Comparar propiedades</h1>
      <p className="note">Deslizá de costado para ver todas. Lo que falta es un dato que no se cargó.</p>
      <div className="tabla-comparar" tabIndex={0} role="region" aria-label="Comparación lado a lado">
        <table>
          <thead>
            <tr>
              <td className="esquina" />
              {fichas.map((f) => (
                <th key={f.id} scope="col">
                  <div className="comp-foto">{f.foto ? <img src={urlMedio(f.foto.id, 'chica', true)} alt="" width={240} height={180} /> : <span className="sin-foto">Sin fotos</span>}</div>
                  <Link href={`/propiedad/${f.slug}`}>{f.titulo}</Link>
                  <span className="note">Código {f.codigo}</span>
                  <BotonFavorito id={f.id} titulo={f.titulo} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map(([nombre, valor]) => (
              <tr key={nombre}>
                <th scope="row">{nombre}</th>
                {fichas.map((f, i) => (
                  <td key={f.id}>{valor(f, i) ?? <span className="note">—</span>}</td>
                ))}
              </tr>
            ))}
            {amenities.map((a) => (
              <tr key={a}>
                <th scope="row">{a}</th>
                {fichas.map((f) => (
                  <td key={f.id}>{f.amenities.some((x) => x.nombre === a) ? 'Sí' : <span className="note">No informa</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
