'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconoAgenda, IconoCasa, IconoConfiguracion, IconoEmbudo, IconoEnchufe, IconoEscudo, IconoEtiqueta, IconoLlave, IconoPaleta, IconoPanel, IconoPersonas, IconoReparto } from '../Iconos';

export type ClaveIcono = 'panel' | 'propiedades' | 'demanda' | 'captacion' | 'agenda' | 'tasaciones' | 'personas' | 'marca' | 'maestros' | 'usuarios' | 'asignacion' | 'integraciones';

export interface ItemMenu {
  href: string;
  etiqueta: string;
  /** Texto de la barra inferior del teléfono (p. ej. "Demanda" en lugar de "Embudo de demanda"). */
  corta: string;
  icono: ClaveIcono;
  /** Pantallas de configuración: no van en la barra inferior del teléfono (siguen en el menú del escritorio y la tablet). */
  soloEscritorio?: boolean;
}

const ICONOS = {
  panel: IconoPanel,
  propiedades: IconoCasa,
  demanda: IconoEmbudo,
  captacion: IconoLlave,
  agenda: IconoAgenda,
  tasaciones: IconoEtiqueta,
  personas: IconoPersonas,
  marca: IconoPaleta,
  maestros: IconoConfiguracion,
  usuarios: IconoEscudo,
  asignacion: IconoReparto,
  integraciones: IconoEnchufe,
} satisfies Record<ClaveIcono, unknown>;

function useActivo() {
  const ruta = usePathname();
  return (href: string) => ruta === href || ruta.startsWith(`${href}/`);
}

/** Barra lateral (escritorio con texto; en tablet el CSS deja solo los íconos). */
export function NavLateral({ items }: { items: ItemMenu[] }) {
  const activo = useActivo();
  return (
    <nav className="nav" aria-label="Principal">
      {items.map((it) => {
        const Icono = ICONOS[it.icono];
        const on = activo(it.href);
        return (
          <Link key={it.href} href={it.href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined} title={it.etiqueta}>
            <Icono />
            <span className="lb">{it.etiqueta}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Barra inferior del teléfono. */
export function NavInferior({ items: todos }: { items: ItemMenu[] }) {
  const activo = useActivo();
  const items = todos.filter((it) => !it.soloEscritorio);
  return (
    <nav className={`tabbar${items.length > 6 ? ' apretada' : ''}`} aria-label="Principal (teléfono)" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((it) => {
        const Icono = ICONOS[it.icono];
        const on = activo(it.href);
        return (
          <Link key={it.href} href={it.href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>
            <Icono tam={24} />
            <span>{it.corta}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Título de la sección en la barra superior del teléfono. */
export function TituloMovil({ items }: { items: ItemMenu[] }) {
  const activo = useActivo();
  return <span className="mt">{items.find((it) => activo(it.href))?.etiqueta ?? ''}</span>;
}
