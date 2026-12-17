import type { Metadata } from 'next';
import Link from 'next/link';
import { BajaAlerta } from '@/components/portal/BajaAlerta';
import { alertaDelEnlace } from '@/server/servicios/cuenta-buscador';

export const metadata: Metadata = { title: 'Dejar de recibir una alerta', robots: { index: false } };

type Props = { searchParams: Promise<{ a?: string; f?: string }> };

/** Desde el enlace del correo: muestra la alerta y un botón para pausarla (abrir el enlace solo no hace nada). */
export default async function Baja({ searchParams }: Props) {
  const { a, f } = await searchParams;
  const id = Number(a);
  const alerta = a && f && /^\d{1,15}$/.test(a) ? await alertaDelEnlace(id, f) : null;
  return (
    <div className="pagina-angosta">
      <section className="card">
        <h1>Dejar de recibir una alerta</h1>
        {!alerta ? (
          <p>El enlace no es válido o la alerta ya no existe. Podés ver tus alertas desde tu cuenta.</p>
        ) : !alerta.activa ? (
          <p>La alerta “{alerta.nombre}” ya está pausada: no te vamos a escribir por ella.</p>
        ) : (
          <BajaAlerta id={id} firma={f!} nombre={alerta.nombre} />
        )}
        <Link href="/mi-cuenta#alertas" className="ln2">
          Ver mis alertas
        </Link>
      </section>
    </div>
  );
}
