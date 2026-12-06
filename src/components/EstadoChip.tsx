// Chip de estado (guion v3.1, "Regla visual de estados"): colores del manual, y cada tipo se
// distingue también por forma e ícono, no solo por color.
// Excepción pedida por el usuario (PLAN.md 4.16): el resultado de una oportunidad usa verde
// (Ganada) y rojo (Perdida). Mantienen el tilde y la cruz para quien no distingue colores.
import { IconoAviso, IconoCruz, IconoInfo, IconoPendiente, IconoTilde } from './Iconos';

export type TipoEstado = 'positivo' | 'en-curso' | 'atencion' | 'negativo' | 'pendiente' | 'ganada' | 'perdida';

const CLASE: Record<TipoEstado, string> = {
  positivo: 'ok', // azul profundo relleno con tilde (Aprobada, Conectado)
  'en-curso': 'inf', // borde cian (en curso o enviado)
  atencion: 'warn', // borde grueso azul profundo con aviso (En revisión, En riesgo)
  negativo: 'bad', // gris oscuro relleno con cruz (Rechazada, Error, Descartado)
  pendiente: 'neu', // borde punteado (pendiente o sin configurar)
  ganada: 'gan', // verde relleno con tilde (solo oportunidad Ganada)
  perdida: 'per', // rojo relleno con cruz (solo oportunidad Perdida)
};

const ICONO: Record<TipoEstado, typeof IconoTilde> = {
  positivo: IconoTilde,
  'en-curso': IconoInfo,
  atencion: IconoAviso,
  negativo: IconoCruz,
  pendiente: IconoPendiente,
  ganada: IconoTilde,
  perdida: IconoCruz,
};

export function EstadoChip({ tipo, children }: { tipo: TipoEstado; children: React.ReactNode }) {
  const Icono = ICONO[tipo];
  return (
    <span className={`st ${CLASE[tipo]}`} data-estado={tipo}>
      <Icono />
      {children}
    </span>
  );
}
