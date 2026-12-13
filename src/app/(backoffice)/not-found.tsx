import Link from 'next/link';

// Enlace viejo, dato borrado o fuera de su alcance: se dice lo mismo para no revelar si existe.
export default function NoEncontrada() {
  return (
    <section className="card stk" style={{ maxWidth: 560 }}>
      <h1>No encontramos esa página</h1>
      <p style={{ margin: 0 }}>Puede que se haya borrado o que no tengas acceso. Si te la pasaron, pedile a esa persona que lo revise.</p>
      <div>
        <Link className="btn p" href="/panel">
          Ir al panel
        </Link>
      </div>
    </section>
  );
}
