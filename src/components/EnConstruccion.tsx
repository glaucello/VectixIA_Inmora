import { EstadoChip } from './EstadoChip';

/** Marcador de pantalla que todavía no se programó. No muestra datos inventados. */
export function EnConstruccion({ titulo, fase, descripcion }: { titulo: string; fase: number; descripcion: string }) {
  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">{titulo}</h1>
        </div>
      </div>
      <section className="card vacio" aria-labelledby="enc-titulo">
        <EstadoChip tipo="pendiente">En construcción · fase {fase}</EstadoChip>
        <h2 id="enc-titulo">Esta pantalla se programa en la fase {fase}</h2>
        <p>{descripcion}</p>
      </section>
    </>
  );
}
