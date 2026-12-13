/* eslint-disable @next/next/no-img-element -- logos de la marca, se muestran tal cual */
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { RegistrarApp } from '@/components/app-agente/InstalarApp';
import { BotonSalir } from '@/components/shell/BotonSalir';
import { Campana } from '@/components/shell/Campana';
import { NavInferior, NavLateral, TituloMovil } from '@/components/shell/Navegacion';
import { generarTokens } from '@/dominio/tokens-marca';
import { urlIconoApp } from '@/server/servicios/app-instalable';
import { menuPara } from '@/server/servicios/menu';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { temaDelSitio, urlLogo } from '@/server/servicios/tema';

// App instalable (PWA): solo desde el panel. El portal público no la ofrece.
export async function generateMetadata(): Promise<Metadata> {
  const t = await temaDelSitio();
  return {
    manifest: '/api/v1/app/manifiesto',
    appleWebApp: { capable: true, title: t.nombreComercial, statusBarStyle: 'default' },
    icons: { icon: '/icon.png', apple: urlIconoApp(t, '180') },
  };
}

// La barra de estado toma el color de la barra superior; el contenido llega a los bordes y se aparta de la muesca (globals.css).
export async function generateViewport(): Promise<Viewport> {
  const t = await temaDelSitio();
  return { width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content', themeColor: generarTokens(t.marca)['--marca-superficie'] };
}

function iniciales(nombre: string): string {
  const p = nombre.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? (p[p.length - 1]?.[0] ?? '') : '')).toUpperCase() || '·';
}

export default async function LayoutBackoffice({ children }: { children: React.ReactNode }) {
  const u = await requerirSesionPagina();
  const items = menuPara(u);
  const tema = await temaDelSitio();
  const marca = tema.nombreComercial;
  const roles = u.roles.join(', ') || 'Sin rol';
  return (
    <div className="app">
      <aside className="side">
        <img className="lg" src={urlLogo(tema, 'horizontal')} alt={marca} />
        <img className="iso" src={urlLogo(tema, 'isotipo')} alt={marca} />
        <NavLateral items={items} />
        <Campana lugar="lateral" />
        <div className="usr">
          <span className="nm">
            {u.nombre} · {roles}
          </span>
          <Link href="/cuenta" className="linkbtn">
            Mi cuenta
          </Link>
          <BotonSalir className="linkbtn" />
        </div>
      </aside>
      <header className="mtop">
        <img src={urlLogo(tema, 'isotipo')} alt={marca} />
        <TituloMovil items={items} />
        <Campana lugar="superior" />
        <details className="menu-usr">
          <summary className="avt">
            <span aria-hidden="true">{iniciales(u.nombre)}</span>
            <span className="sr-only">Menú de {u.nombre}</span>
          </summary>
          <div className="pop">
            <span>
              {u.nombre} · {roles}
            </span>
            <Link href="/cuenta" className="linkbtn">
              Mi cuenta
            </Link>
            <BotonSalir className="linkbtn" />
          </div>
        </details>
      </header>
      <main className="main" id="contenido">
        {children}
      </main>
      <NavInferior items={items} />
      <RegistrarApp />
    </div>
  );
}
