import { EstadoChip, type TipoEstado } from '@/components/EstadoChip';
import { NOMBRE_OPERACION, type Operacion } from '@/dominio/propiedades';
import { monto, NOMBRE_TERMOMETRO, type Comparacion, type EstadoTermometro, type Umbrales } from '@/dominio/termometro';

const CHIP: Record<EstadoTermometro, TipoEstado> = {
  nueva: 'pendiente',
  con_movimiento: 'positivo',
  miran_no_consultan: 'atencion',
  sin_movimiento: 'atencion',
};

const LECTURA = { arriba: 'arriba de', en_linea: 'en línea con', abajo: 'debajo de' } as const;
const SUFIJO = { total: '', mensual: ' por mes', diario: ' por día', semanal: ' por semana' } as const;

/** Banda de precios por m² de las parecidas (del cuartil bajo al alto), la mediana y esta propiedad. */
function Banda({ c }: { c: Comparacion }) {
  const min = Math.min(c.bajo, c.precioM2) * 0.9;
  const max = Math.max(c.alto, c.precioM2) * 1.1;
  const pos = (v: number) => `${((v - min) / (max - min)) * 100}%`;
  return (
    <div className="term-banda" aria-hidden="true">
      <span className="term-rango" style={{ left: pos(c.bajo), width: `calc(${pos(c.alto)} - ${pos(c.bajo)})` }} />
      <span className="term-mediana" style={{ left: pos(c.mediana) }} />
      <span className={`term-esta ${c.lectura}`} style={{ left: pos(c.precioM2) }} />
    </div>
  );
}

function Leyenda() {
  return (
    <p className="term-leyenda" aria-hidden="true">
      <span>
        <i className="l-esta" /> Esta propiedad
      </span>
      <span>
        <i className="l-mediana" /> Mediana
      </span>
      <span>
        <i className="l-rango" /> La mitad de las parecidas
      </span>
    </p>
  );
}

function Precio({ c }: { c: Comparacion }) {
  const m2 = (v: number) => `${monto(v, c.moneda)}/m²${SUFIJO[c.periodo]}`;
  return (
    <div className="term-precio">
      <h3>{NOMBRE_OPERACION[c.operacion]}</h3>
      <p>
        <b>{m2(c.precioM2)}</b> ({c.diferenciaPct > 0 ? '+' : ''}
        {c.diferenciaPct} %): {LECTURA[c.lectura]} la mediana de {c.cantidad} parecidas, {m2(c.mediana)}.
      </p>
      <Banda c={c} />
      <Leyenda />
      <p className="note">
        La mitad de las parecidas está entre {m2(c.bajo)} y {m2(c.alto)}. En la mediana, con {c.supCubierta.toLocaleString('es-AR')} m² cubiertos, sería {monto(c.sugerido, c.moneda)}.
      </p>
    </div>
  );
}

/** Tarjeta "Termómetro" de la ficha: cómo viene en el sitio y cómo está su precio frente al mercado. */
export function TermometroPropiedad({
  estado,
  explicacion,
  umbrales,
  comparaciones,
  sinComparar,
  sugerencias,
}: {
  estado: EstadoTermometro | null;
  explicacion: string | null;
  umbrales: Umbrales;
  comparaciones: Comparacion[];
  sinComparar: { operacion: Operacion; motivo: 'superficie' | 'pocas' }[];
  sugerencias: string[];
}) {
  if (!estado && comparaciones.length === 0 && sinComparar.length === 0) return null;
  return (
    <section className="card termometro" id="termometro" aria-labelledby="h-termometro">
      <div className="titulo-seccion">
        <h2 id="h-termometro">Termómetro</h2>
        {estado && <EstadoChip tipo={CHIP[estado]}>{NOMBRE_TERMOMETRO[estado]}</EstadoChip>}
      </div>
      {explicacion ? <p>{explicacion}</p> : <p className="note">Cuando esté publicada, acá vas a ver cómo viene en el sitio. Mientras, sirve para revisar el precio.</p>}
      {sugerencias.length > 0 && (
        <div className="term-sugerencias">
          <h3>Qué hacer</h3>
          <ul>
            {sugerencias.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {comparaciones.map((c) => (
        <Precio key={c.operacion} c={c} />
      ))}
      {(['superficie', 'pocas'] as const).map((m) => {
        const ops = sinComparar.filter((s) => s.motivo === m).map((s) => NOMBRE_OPERACION[s.operacion].toLowerCase());
        if (!ops.length) return null;
        const cuales = ops.length > 1 ? `${ops.slice(0, -1).join(', ')} y ${ops.at(-1)}` : ops[0];
        return (
          <p key={m} className="note">
            {m === 'superficie' ? `Cargá la superficie cubierta para comparar el precio con el mercado (${cuales}).` : `Todavía no hay suficientes parecidas en la cartera (mismo tipo, zona y moneda) para comparar el precio (${cuales}).`}
          </p>
        );
      })}
      <p className="note">
        Parecidas: mismo tipo, operación y moneda, en la zona o las vecinas, publicadas o ya cerradas. Se marca &quot;la miran y no consultan&quot; desde {umbrales.vistasPorConsulta} vistas por consulta (o esas vistas sin ninguna consulta), y
        &quot;sin movimiento&quot; con {umbrales.dias} días sin consultas ni visitas.
      </p>
    </section>
  );
}
