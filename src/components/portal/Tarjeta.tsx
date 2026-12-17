/* eslint-disable @next/next/no-img-element -- fotos propias ya optimizadas (WebP a medida) */
import Link from 'next/link';
import { urlMedio } from '@/dominio/medios';
import { NOMBRE_ESTADO_PORTAL, superficie, type TarjetaPortal } from '@/dominio/portal-busqueda';
import { NOMBRE_OPERACION, precioTexto } from '@/dominio/propiedades';
import { BotonFavorito } from './BotonFavorito';

const m2 = (n: number) => `${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })} m²`;

/** Tarjeta de resultado. Sin hooks: se usa tanto en el servidor como dentro de la lista con mapa. */
export function Tarjeta({ t, prioridad = false, favorito = true }: { t: TarjetaPortal; prioridad?: boolean; favorito?: boolean }) {
  const sup = superficie(t);
  const op = t.operaciones[0];
  const estado = NOMBRE_ESTADO_PORTAL[t.estado];
  const datos = [
    sup && m2(sup),
    t.ambientes && `${t.ambientes} amb.`,
    t.dormitorios && `${t.dormitorios} dorm.`,
    t.banos && `${t.banos} ${t.banos === 1 ? 'baño' : 'baños'}`,
    t.cocheras && (t.cocheras === 1 ? 'Cochera' : `${t.cocheras} cocheras`),
  ].filter(Boolean) as string[];
  return (
    <article className="tarjeta" data-id={t.id}>
      <div className="tarjeta-foto">
        {t.foto ? (
          <img
            src={urlMedio(t.foto.id, 'chica', true)}
            alt={t.foto.alt ?? ''}
            width={480}
            height={t.foto.ancho && t.foto.alto ? Math.round((480 * t.foto.alto) / t.foto.ancho) : 360}
            loading={prioridad ? 'eager' : 'lazy'}
            fetchPriority={prioridad ? 'high' : undefined}
          />
        ) : (
          <span className="sin-foto">Sin fotos todavía</span>
        )}
        <div className="sobre-foto">
          {op && <span className="chip">{t.operaciones.map((o) => NOMBRE_OPERACION[o.operacion]).join(' y ')}</span>}
          {t.destacada && <span className="chip alt">Destacada</span>}
          {estado && <span className="chip alt">{estado}</span>}
        </div>
        {t.fotos > 1 && <span className="cnt" aria-label={`${t.fotos} fotos`}>{t.fotos} fotos</span>}
        {favorito && <BotonFavorito id={t.id} titulo={t.titulo} />}
      </div>
      <div className="tarjeta-info">
        <div className="precio">{op ? precioTexto(op) : 'Consultar'}</div>
        {t.operaciones[1] && <div className="precio-2">{NOMBRE_OPERACION[t.operaciones[1].operacion]}: {precioTexto(t.operaciones[1])}</div>}
        <h3>
          {/* El enlace cubre toda la tarjeta (ver .tarjeta a::after en el CSS). */}
          <Link href={`/propiedad/${t.slug}`}>{t.titulo}</Link>
        </h3>
        <div className="ubic">{t.ubicacion}</div>
        {datos.length > 0 && (
          <ul className="feats" aria-label="Características">
            {datos.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
