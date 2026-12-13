/* eslint-disable @next/next/no-img-element -- fotos propias ya optimizadas (WebP a medida) */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LlavesDia } from '@/components/app-agente/LlavesDia';
import { SacarFotos } from '@/components/app-agente/SacarFotos';
import { IconoRuta } from '@/components/Iconos';
import { EstadoPropiedad } from '@/components/propiedades/EstadoPropiedad';
import { urlComoLlegar } from '@/dominio/app-agente';
import { urlMedio } from '@/dominio/medios';
import { NOMBRE_CONSERVACION, NOMBRE_OPERACION, precioTexto, tituloPorDefecto, type Propiedad } from '@/dominio/propiedades';
import { fichaCalle } from '@/server/servicios/app-agente';
import { ErrorApp } from '@/server/servicios/errores';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Propiedad' };

const num = (x: number) => x.toLocaleString('es-AR', { maximumFractionDigits: 2 });
const mayuscula = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Solo lo que está cargado. */
function datos(p: Propiedad): [string, string][] {
  const expensas = (precio: number | null) => (precio ? precioTexto({ precio, moneda: p.monedaExpensas ?? 'ARS', periodo: 'mensual', precioVisible: true }) : null);
  const r: [string, string | null][] = [
    ['Ambientes', p.ambientes ? String(p.ambientes) : null],
    ['Dormitorios', p.dormitorios !== null ? String(p.dormitorios) : null],
    ['Baños', p.banos !== null ? String(p.banos) : null],
    ['Cocheras', p.cocheras ? String(p.cocheras) : null],
    ['Superficie cubierta', p.supCubierta ? `${num(p.supCubierta)} m²` : null],
    ['Superficie total', p.supTotal ? `${num(p.supTotal)} m²` : null],
    ['Terreno', p.supTerreno ? `${num(p.supTerreno)} m²` : null],
    ['Antigüedad', p.aEstrenar ? 'A estrenar' : p.antiguedad !== null ? `${p.antiguedad} ${p.antiguedad === 1 ? 'año' : 'años'}` : null],
    ['Conservación', p.conservacion ? NOMBRE_CONSERVACION[p.conservacion] : null],
    ['Disposición', p.disposicion ? mayuscula(p.disposicion) : null],
    ['Orientación', p.orientacion ? mayuscula(p.orientacion) : null],
    ['Expensas', expensas(p.expensas)],
    ['Expensas extraordinarias', expensas(p.expensasExtra)],
  ];
  return r.filter((x): x is [string, string] => x[1] !== null);
}

// Ficha de solo lectura para la calle: lo que se contesta en la visita, sin el formulario de edición.
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const u = await requerirSesionPagina('propiedades.ver');
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const f = await fichaCalle(u, Number(id)).catch((e: unknown) => {
    if (e instanceof ErrorApp && e.estado === 404) notFound();
    throw e;
  });
  const p = f.propiedad;
  const calle = [p.calle, p.altura].filter(Boolean).join(' ');
  const direccion = [calle, p.piso && `piso ${p.piso}`, p.depto && `depto ${p.depto}`, p.entreCalles && `entre ${p.entreCalles}`].filter(Boolean).join(', ');
  const caracteristicas = datos(p);
  return (
    <div className="calle">
      <p className="crumb">
        <Link href="/hoy">‹ Mi día</Link>
      </p>
      <div className="calle-cab">
        <h1>{p.titulo ?? tituloPorDefecto(p)}</h1>
        <p className="note">
          {p.codigo}. {direccion ? `${direccion}. ` : ''}
          {p.ubicacion}
        </p>
        <div>
          <EstadoPropiedad estado={p.estado} />
        </div>
        {p.operaciones.map((o) => (
          <p key={o.operacion} className="calle-precio">
            {NOMBRE_OPERACION[o.operacion]} <b>{precioTexto({ ...o, precioVisible: true })}</b>
            {!o.precioVisible && <span className="note">El precio no se muestra en el portal.</span>}
            {o.condiciones && <span className="note">{o.condiciones}</span>}
          </p>
        ))}
      </div>

      {f.fotos.length > 0 && (
        <ul className="calle-fotos" aria-label="Fotos" tabIndex={0}>
          {f.fotos.map((x, i) => (
            <li key={x.id}>
              <img src={urlMedio(x.id, 'media', x.publica)} alt={x.alt} loading={i < 2 ? 'eager' : 'lazy'} />
            </li>
          ))}
        </ul>
      )}

      <section className="card stk" aria-label="En la visita">
        <a className="btn dk" href={urlComoLlegar(f.lugar.destino)} target="_blank" rel="noopener noreferrer">
          <IconoRuta tam={20} /> Cómo llegar
        </a>
        <SacarFotos propiedadId={p.id} lugar={f.lugar.lugarFotos} />
        <LlavesDia llaves={f.lugar.llaves} usuarioId={u.id} fin={null} />
      </section>

      <section className="card" aria-labelledby="h-datos">
        <h2 id="h-datos">Características</h2>
        {caracteristicas.length === 0 ? (
          <p className="note">Todavía no se cargaron.</p>
        ) : (
          <dl className="calle-datos">
            {caracteristicas.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {f.amenities.length > 0 && <p>Además: {f.amenities.join(', ')}.</p>}
      </section>
      {p.descripcion && (
        <section className="card" aria-labelledby="h-desc">
          <h2 id="h-desc">Descripción</h2>
          <p style={{ whiteSpace: 'pre-line' }}>{p.descripcion}</p>
        </section>
      )}
      {f.completa && (
        <Link className="linkbtn" href={`/propiedades/${p.id}`}>
          Abrir la ficha completa
        </Link>
      )}
    </div>
  );
}
