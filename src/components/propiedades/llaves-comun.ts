// Compartido entre la ficha (cliente) y el tablero de llaves (servidor).
import type { TipoEstado } from '@/components/EstadoChip';
import type { EstadoLlave } from '@/dominio/medios';

export const CHIP_LLAVE: Record<EstadoLlave, TipoEstado> = {
  en_oficina: 'positivo',
  retirada: 'en-curso',
  devuelta_propietario: 'pendiente',
  extraviada: 'negativo',
};

export const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
