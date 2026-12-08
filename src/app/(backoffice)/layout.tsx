/* eslint-disable @next/next/no-img-element -- logos de la marca, se muestran tal cual */
import Link from 'next/link';
import { BotonSalir } from '@/components/shell/BotonSalir';
import { Campana } from '@/components/shell/Campana';
import { NavInferior, NavLateral, TituloMovil } from '@/components/shell/Navegacion';
import { menuPara } from '@/server/servicios/menu';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { temaDelSitio, urlLogo } from '@/server/servicios/tema';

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
    </div>
  );
}
