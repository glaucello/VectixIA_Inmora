import { EstadoChip } from '@/components/EstadoChip';
import { NOMBRE_ESTADO_TASACION, type EstadoTasacion } from '@/dominio/tasaciones';

export function ChipTasacion({ t }: { t: { estado: EstadoTasacion } }) {
  const tipo = t.estado === 'informada' ? 'positivo' : t.estado === 'cancelada' ? 'negativo' : t.estado === 'realizada' ? 'en-curso' : 'pendiente';
  return <EstadoChip tipo={tipo}>{NOMBRE_ESTADO_TASACION[t.estado]}</EstadoChip>;
}
