// Estado de una visita con forma e ícono además del color (regla visual de estados).
import { EstadoChip } from '@/components/EstadoChip';
import { faltaDevolucion, NOMBRE_ESTADO_VISITA, type Visita } from '@/dominio/agenda';

export function ChipVisita({ v, ahora }: { v: Pick<Visita, 'estado' | 'fin'>; ahora: Date }) {
  if (faltaDevolucion(v, ahora)) return <EstadoChip tipo="atencion">Falta la devolución</EstadoChip>;
  switch (v.estado) {
    case 'confirmada':
      return <EstadoChip tipo="positivo">{NOMBRE_ESTADO_VISITA.confirmada}</EstadoChip>;
    case 'realizada':
      return <EstadoChip tipo="en-curso">{NOMBRE_ESTADO_VISITA.realizada}</EstadoChip>;
    case 'cancelada':
    case 'ausente':
      return <EstadoChip tipo="negativo">{NOMBRE_ESTADO_VISITA[v.estado]}</EstadoChip>;
    default:
      return <EstadoChip tipo="pendiente">{NOMBRE_ESTADO_VISITA.solicitada}</EstadoChip>;
  }
}
