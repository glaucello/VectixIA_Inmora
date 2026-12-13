'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { IconoAgenda, IconoCasa, IconoConfiguracion, IconoEdificio, IconoEmbudo, IconoEnchufe, IconoEscudo, IconoEtiqueta, IconoHoy, IconoLlave, IconoMas, IconoPaleta, IconoPanel, IconoPersonas, IconoReparto } from '../Iconos';

export type ClaveIcono = 'panel' | 'hoy' | 'propiedades' | 'demanda' | 'captacion' | 'agenda' | 'tasaciones' | 'personas' | 'marca' | 'maestros' | 'usuarios' | 'asignacion' | 'integraciones' | 'inmobiliaria';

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
  hoy: IconoHoy,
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
  inmobiliaria: IconoEdificio,
} satisfies Record<ClaveIcono, unknown>;

function useActivo() {
  const ruta = usePathname();
  return (href: string) => ruta === href || ruta.startsWith(`${href}/`);
}

/** Barra lateral (escritorio con texto; en tablet el CSS deja solo los íconos). */
export function NavLateral({ items }: { items: ItemMenu[] }) {
  const activo = useActivo();
  const ruta = usePathname();
  const raiz = useRef<HTMLElement>(null);
  // Con pantallas bajas la lista se desplaza: la sección abierta tiene que quedar a la vista.
  useEffect(() => {
    void raiz.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [ruta]);
  return (
    <nav ref={raiz} className="nav" aria-label="Principal">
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

const MAX_BARRA = 5;
/** Lo que más se usa en la calle: queda a mano cuando no entra todo. */
const PRIMERO = ['/hoy', '/agenda', '/propiedades', '/personas'];

/** Reparte el menú del teléfono: hasta 5 secciones van todas; si hay más, las 4 principales y el resto en "Más". */
export function repartirBarra(todos: ItemMenu[]): { barra: ItemMenu[]; resto: ItemMenu[] } {
  const items = todos.filter((it) => !it.soloEscritorio);
  if (items.length <= MAX_BARRA) return { barra: items, resto: [] };
  const orden = (it: ItemMenu) => (PRIMERO.includes(it.href) ? PRIMERO.indexOf(it.href) : PRIMERO.length);
  const ordenados = [...items].sort((a, b) => orden(a) - orden(b));
  return { barra: ordenados.slice(0, MAX_BARRA - 1), resto: ordenados.slice(MAX_BARRA - 1) };
}

/** Barra inferior del teléfono. */
export function NavInferior({ items: todos }: { items: ItemMenu[] }) {
  const activo = useActivo();
  const { barra, resto } = repartirBarra(todos);
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => raiz.current && !raiz.current.contains(e.target as Node) && setAbierto(false);
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAbierto(false);
      boton.current?.focus();
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);

  const enlace = (it: ItemMenu) => {
    const Icono = ICONOS[it.icono];
    const on = activo(it.href);
    return (
      <Link key={it.href} href={it.href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined} onClick={() => setAbierto(false)}>
        <Icono tam={24} />
        <span>{it.corta}</span>
      </Link>
    );
  };
  const enResto = resto.some((it) => activo(it.href));
  return (
    <nav ref={raiz} className="tabbar" aria-label="Principal (teléfono)" style={{ gridTemplateColumns: `repeat(${barra.length + (resto.length ? 1 : 0)}, 1fr)` }}>
      {barra.map(enlace)}
      {resto.length > 0 && (
        <>
          <button ref={boton} type="button" className={enResto || abierto ? 'on' : undefined} aria-expanded={abierto} aria-controls="mas-secciones" onClick={() => setAbierto(!abierto)}>
            <IconoMas tam={24} />
            <span>Más</span>
          </button>
          <div id="mas-secciones" className="tab-mas" hidden={!abierto}>
            {resto.map(enlace)}
          </div>
        </>
      )}
    </nav>
  );
}

/** Título de la sección en la barra superior del teléfono. */
export function TituloMovil({ items }: { items: ItemMenu[] }) {
  const activo = useActivo();
  return <span className="mt">{items.find((it) => activo(it.href))?.etiqueta ?? ''}</span>;
}
