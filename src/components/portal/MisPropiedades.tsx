import Link from 'next/link';
import { ESTADO_PARA_DUENO } from '@/dominio/propietarios';
import { NOMBRE_OPERACION, precioTexto } from '@/dominio/propiedades';
import type { PropiedadDueno } from '@/dominio/propietarios';

export const direccionDueno = (p: Pick<PropiedadDueno, 'calle' | 'altura' | 'piso' | 'depto'>) =>
  [[p.calle, p.altura].filter(Boolean).join(' '), p.piso ? `piso ${p.piso}` : null, p.depto ? `depto. ${p.depto}` : null].filter(Boolean).join(', ');

export const precioDueno = (p: PropiedadDueno) =>
  p.operaciones.map((o) => `${NOMBRE_OPERACION[o.operacion]}: ${o.precio === null ? 'a tasar' : precioTexto({ ...o, precioVisible: true })}`).join(' · ');

/** Lista de las propiedades del dueño en su cuenta del sitio. */
export function MisPropiedades({ propiedades }: { propiedades: PropiedadDueno[] }) {
  return (
    <ul className="mis-propiedades">
      {propiedades.map((p) => (
        <li key={p.id}>
          <Link href={`/mi-cuenta/propiedades/${p.codigo}`}>
            <span className="mp-cab">
              <b>{direccionDueno(p) || `${p.tipo} en ${p.ubicacion}`}</b>
              <span className={`mp-estado e-${p.estado}`}>{ESTADO_PARA_DUENO[p.estado].nombre}</span>
            </span>
            <span className="note">
              {p.tipo} en {p.ubicacion} · {precioDueno(p)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
