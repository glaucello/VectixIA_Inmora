import { EstadoChip, type TipoEstado } from '@/components/EstadoChip';
import { NOMBRE_ESTADO, type EstadoPropiedad as Estado } from '@/dominio/propiedades';

const TIPO: Record<Estado, TipoEstado> = {
  borrador: 'pendiente',
  pendiente_revision: 'atencion',
  pendiente_tasacion: 'atencion',
  activa: 'positivo',
  reservada: 'en-curso',
  en_negociacion: 'en-curso',
  vendida: 'positivo',
  alquilada: 'positivo',
  pausada: 'negativo',
  baja: 'negativo',
};

export function EstadoPropiedad({ estado }: { estado: Estado }) {
  return <EstadoChip tipo={TIPO[estado]}>{NOMBRE_ESTADO[estado]}</EstadoChip>;
}
