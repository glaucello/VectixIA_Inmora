import Link from 'next/link';

export default function PropiedadNoEncontrada() {
  return (
    <div className="bloque">
      <div className="card vacio">
        <h1>Esta propiedad ya no está publicada</h1>
        <p>Puede que se haya vendido, alquilado o que el enlace esté incompleto. Mirá las que tenemos disponibles.</p>
        <Link href="/buscar" className="btn p">
          Ver propiedades disponibles
        </Link>
      </div>
    </div>
  );
}
