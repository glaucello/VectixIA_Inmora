import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { ContactoFicha } from '@/components/portal/ContactoFicha';
import { FormularioConsulta } from '@/components/portal/FormularioConsulta';
import { Galeria } from '@/components/portal/Galeria';
import { MapaFicha } from '@/components/portal/MapaFicha';
import { urlMedio } from '@/dominio/medios';
import { aQuery, codigoDeSlug, enlaceWhatsapp, NOMBRE_ESTADO_PORTAL, recorridoEmbebido, slugFicha, superficie, videoEmbebido, type FichaPortal } from '@/dominio/portal-busqueda';
import { NOMBRE_CONSERVACION, NOMBRE_OPERACION, precioTexto } from '@/dominio/propiedades';
import { claveMapa, contacto, ficha } from '@/server/servicios/portal-busqueda';

type Props = { params: Promise<{ slug: string }> };

const cargar = cache(async (slug: string) => {
  const codigo = codigoDeSlug(slug);
  return codigo ? ficha(codigo) : null;
});

const m2 = (n: number | null) => (n === null ? null : `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })} m²`);
const plata = (n: number, moneda: 'ARS' | 'USD' | null) => `${moneda === 'USD' ? 'USD' : '$'} ${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

function resumen(f: FichaPortal): string {
  const partes = [f.operaciones[0] && `${NOMBRE_OPERACION[f.operaciones[0].operacion]}: ${precioTexto(f.operaciones[0])}`, m2(superficie(f)), f.ambientes && `${f.ambientes} ambientes`, f.ubicacion].filter(Boolean);
  const desc = f.descripcion?.replace(/\s+/g, ' ').trim();
  return `${partes.join(' · ')}.${desc ? ` ${desc}` : ''}`.slice(0, 300);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = await cargar((await params).slug);
  if (!f) return { title: 'Propiedad no encontrada' };
  const portada = f.medios.find((m) => m.tipo === 'foto');
  return {
    title: `${f.titulo} · ${f.codigo}`,
    description: resumen(f),
    alternates: { canonical: `/propiedad/${f.slug}` },
    openGraph: {
      type: 'website',
      title: f.titulo,
      description: resumen(f),
      url: `/propiedad/${f.slug}`,
      images: portada ? [{ url: urlMedio(portada.id, 'grande', true), alt: portada.alt ?? f.titulo }] : [],
    },
  };
}

export default async function FichaPublica({ params }: Props) {
  const { slug } = await params;
  const f = await cargar(slug);
  if (!f) notFound();
  // El título puede cambiar: la URL vieja lleva a la nueva (una sola URL por propiedad).
  if (slug !== slugFicha(f.codigo, f.titulo)) permanentRedirect(`/propiedad/${f.slug}`);

  const [datos, clave] = await Promise.all([contacto(), Promise.resolve(claveMapa())]);
  const base = (process.env.APP_URL ?? '').replace(/\/$/, '');
  const mensaje = `Hola, me interesa la propiedad ${f.codigo}: ${f.titulo}${base ? ` (${base}/propiedad/${f.slug})` : ''}`;
  const whatsapp = datos.whatsapp ? enlaceWhatsapp(datos.whatsapp, mensaje) : null;
  const fotos = f.medios.filter((m) => m.tipo === 'foto');
  const planos = f.medios.filter((m) => m.tipo === 'plano');
  const video = videoEmbebido(f.videoUrl);
  const recorrido = recorridoEmbebido(f.tour360Url);
  const estado = NOMBRE_ESTADO_PORTAL[f.estado];
  const op = f.operaciones[0];

  const caracteristicas: [string, string | number | null][] = [
    ['Superficie total', m2(f.supTotal)],
    ['Superficie cubierta', m2(f.supCubierta)],
    ['Semicubierta', m2(f.supSemicubierta)],
    ['Terreno', m2(f.supTerreno)],
    ['Ambientes', f.ambientes],
    ['Dormitorios', f.dormitorios],
    ['Baños', f.banos],
    ['Toilettes', f.toilettes],
    ['Cocheras', f.cocheras],
    ['Antigüedad', f.aEstrenar ? 'A estrenar' : f.antiguedad !== null ? (f.antiguedad === 0 ? 'Menos de 1 año' : `${f.antiguedad} ${f.antiguedad === 1 ? 'año' : 'años'}`) : null],
    ['Disposición', f.disposicion && capital(f.disposicion)],
    ['Orientación', f.orientacion && capital(f.orientacion)],
    ['Estado', f.conservacion && (NOMBRE_CONSERVACION[f.conservacion as keyof typeof NOMBRE_CONSERVACION] ?? capital(f.conservacion))],
  ];
  const datosVisibles = caracteristicas.filter(([, v]) => v !== null && v !== '' && v !== 0);

  return (
    <article className="ficha">
      <nav aria-label="Migas de pan" className="miga">
        <ol>
          <li>
            <Link href="/">Inicio</Link>
          </li>
          {op && (
            <li>
              <Link href={`/buscar${aQuery({ operacion: op.operacion })}`}>{NOMBRE_OPERACION[op.operacion]}</Link>
            </li>
          )}
          {f.migas.slice(-2).map((m) => (
            <li key={m.id}>
              <Link href={`/buscar${aQuery({ operacion: op?.operacion, ubicacion: m.id })}`}>{m.nombre}</Link>
            </li>
          ))}
          <li aria-current="page">{f.codigo}</li>
        </ol>
      </nav>

      <Galeria fotos={fotos} titulo={f.titulo} />

      <div className="ficha-cols">
        <div className="ficha-principal">
          <div className="row">
            {f.operaciones.map((o) => (
              <span key={o.operacion} className="chip">
                {NOMBRE_OPERACION[o.operacion]}
              </span>
            ))}
            {estado && <span className="chip alt">{estado}</span>}
            <span className="note">Código {f.codigo}</span>
          </div>
          <h1>{f.titulo}</h1>
          <p className="ubic">
            {f.ubicacion}
            {f.ubicacionPublica !== 'exacta' && <span className="note"> (ubicación aproximada)</span>}
          </p>

          {datosVisibles.length > 0 && (
            <section aria-labelledby="h-datos">
              <h2 id="h-datos">Características</h2>
              <dl className="datos">
                {datosVisibles.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {f.descripcion && (
            <section aria-labelledby="h-desc">
              <h2 id="h-desc">Descripción</h2>
              <div className="descripcion">{f.descripcion}</div>
            </section>
          )}

          {f.amenities.length > 0 && (
            <section aria-labelledby="h-amen">
              <h2 id="h-amen">Comodidades</h2>
              <ul className="amenities-lista">
                {f.amenities.map((a) => (
                  <li key={a.nombre}>{a.nombre}</li>
                ))}
              </ul>
            </section>
          )}

          {planos.length > 0 && (
            <section aria-labelledby="h-planos">
              <h2 id="h-planos">Planos</h2>
              <ul className="planos">
                {planos.map((p, k) => (
                  <li key={p.id}>
                    <a href={urlMedio(p.id, 'grande', true)} target="_blank" rel="noopener">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urlMedio(p.id, 'media', true)} alt={p.alt ?? `Plano ${k + 1} de ${f.titulo}`} loading="lazy" width={1024} height={p.ancho && p.alto ? Math.round((1024 * p.alto) / p.ancho) : 768} />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(video || f.videoUrl) && (
            <section aria-labelledby="h-video">
              <h2 id="h-video">Video</h2>
              {video ? (
                <div className="embebido">
                  <iframe src={video} title={`Video de ${f.titulo}`} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
                </div>
              ) : (
                <a href={f.videoUrl!} target="_blank" rel="noopener nofollow">
                  Ver el video
                </a>
              )}
            </section>
          )}

          {(recorrido || f.tour360Url) && (
            <section aria-labelledby="h-360">
              <h2 id="h-360">Recorrido 360°</h2>
              {recorrido ? (
                <div className="embebido">
                  <iframe src={recorrido} title={`Recorrido 360° de ${f.titulo}`} loading="lazy" allow="fullscreen; xr-spatial-tracking" />
                </div>
              ) : (
                <a href={f.tour360Url!} target="_blank" rel="noopener nofollow">
                  Abrir el recorrido 360°
                </a>
              )}
            </section>
          )}

          <section aria-labelledby="h-ubic">
            <h2 id="h-ubic">Ubicación</h2>
            {f.punto && clave ? (
              <MapaFicha clave={clave} lat={f.punto.lat} lon={f.punto.lon} exacta={f.ubicacionPublica === 'exacta'} />
            ) : (
              <p className="note">{f.ubicacion}</p>
            )}
            {f.ubicacionPublica !== 'exacta' && <p className="note">Mostramos un área aproximada para cuidar la privacidad del propietario. La dirección exacta te la damos al coordinar la visita.</p>}
          </section>
        </div>

        <aside className="caja-contacto" aria-label="Precio y contacto">
          {f.operaciones.map((o) => (
            <div key={o.operacion} className="precio-op">
              {f.operaciones.length > 1 && <span className="note">{NOMBRE_OPERACION[o.operacion]}</span>}
              <div className="precio">{precioTexto(o)}</div>
              {o.condiciones && <div className="note">{o.condiciones}</div>}
            </div>
          ))}
          {f.expensas !== null && f.expensas > 0 && (
            <div className="note">
              Expensas {plata(f.expensas, f.monedaExpensas)}
              {f.expensasExtra ? ` + extraordinarias ${plata(f.expensasExtra, f.monedaExpensas)}` : ''}
            </div>
          )}
          <ContactoFicha propiedadId={f.id} whatsapp={whatsapp} telefono={datos.telefono} email={datos.email} asunto={`Consulta por ${f.codigo}: ${f.titulo}`} />
          <p className="note">Mencioná el código {f.codigo} para que te atiendan más rápido.</p>
          <h2 className="consulta-titulo">O dejanos tus datos</h2>
          <FormularioConsulta propiedadId={f.id} codigo={f.codigo} />
        </aside>
      </div>
    </article>
  );
}
