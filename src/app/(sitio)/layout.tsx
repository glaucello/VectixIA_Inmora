/* eslint-disable @next/next/no-img-element -- logo PNG aprobado, se muestra tal cual */
import type { Metadata } from 'next';
import Link from 'next/link';
import { firmaMatriculado } from '@/dominio/inmobiliaria';
import { generarTokens } from '@/dominio/tokens-marca';
import { urlLogo } from '@/dominio/tema';
import { cuentaPortalActual } from '@/server/portal-http';
import { contacto, matriculado } from '@/server/servicios/portal-busqueda';
import { temaDelSitio } from '@/server/servicios/tema';

// El portal público vive en la raíz (inicio, /buscar, /propiedad/…). Se indexa solo en producción
// bajo HTTPS: las instalaciones de prueba y la PC de desarrollo no aparecen en los buscadores.
export function generateMetadata(): Metadata {
  const indexar = process.env.NODE_ENV === 'production' && (process.env.APP_URL ?? '').startsWith('https://');
  return {
    robots: { index: indexar, follow: indexar },
    ...(process.env.APP_URL ? { metadataBase: new URL(process.env.APP_URL) } : {}),
  };
}

export default async function LayoutSitio({ children }: { children: React.ReactNode }) {
  const [tema, datos, cuenta, corredor] = await Promise.all([temaDelSitio(), contacto(), cuentaPortalActual(), matriculado()]);
  const logo = generarTokens(tema.marca)['--marca-cabecera-logo'] === 'negativo' ? urlLogo(tema, 'negativo') : urlLogo(tema, 'horizontal');
  const anio = new Date().getFullYear();
  return (
    <div className="sitio">
      <a className="saltar" href="#contenido">
        Ir al contenido
      </a>
      <header className="sitio-cab">
        <Link href="/" className="sitio-logo">
          <img src={logo} alt={`${tema.nombreComercial}, inicio`} />
        </Link>
        <nav aria-label="Principal">
          <Link href="/buscar?op=venta">Comprar</Link>
          <Link href="/buscar?op=alquiler">Alquilar</Link>
          <Link href="/buscar?op=alquiler_temporario">Temporarios</Link>
          <Link href="/tasar">Tasá tu propiedad</Link>
        </nav>
        <div className="sitio-cuenta">
          {cuenta ? (
            <Link href="/mi-cuenta" className="btn sm">
              {cuenta.nombre.split(' ')[0] || 'Mi cuenta'}
            </Link>
          ) : (
            <Link href="/portal/ingresar" className="btn sm">
              Ingresar
            </Link>
          )}
        </div>
      </header>
      <main id="contenido" tabIndex={-1}>
        {children}
      </main>
      <footer className="sitio-pie">
        <div>
          <b>{tema.nombreComercial}</b>
          {datos.domicilio && <div>{datos.domicilio}</div>}
          <div className="row" style={{ gap: '4px 14px' }}>
            {datos.telefono && <a href={`tel:${datos.telefono.replace(/[^\d+]/g, '')}`}>{datos.telefono}</a>}
            {datos.email && <a href={`mailto:${datos.email}`}>{datos.email}</a>}
          </div>
          {(datos.razonSocial || datos.cuit) && <div className="note">{[datos.razonSocial, datos.cuit && `CUIT ${datos.cuit}`].filter(Boolean).join(', ')}</div>}
          {corredor && <div className="note">Corredor responsable: {firmaMatriculado(corredor)}</div>}
          {datos.textoLegal && <p className="note">{datos.textoLegal}</p>}
        </div>
        <div className="note">
          © {anio} {tema.nombreComercial} · <Link href="/tasar">Tasá tu propiedad</Link> · <Link href="/publicar">Publicá tu propiedad</Link> · <Link href="/login">Acceso del equipo</Link> · Desarrollado por VectixIA Inmora
        </div>
      </footer>
    </div>
  );
}
