// Piezas comunes del CRM (tablero, ficha 360 y panel).
import { EstadoChip } from '@/components/EstadoChip';
import { tiempoRelativo, type Etapa, type Sla } from '@/dominio/crm';

export const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
/** "8 dic"; si es de otro año, "8 dic 2027". */
export const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  const otroAnio = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', ...(otroAnio ? { year: 'numeric' } : {}), timeZone: 'America/Argentina/Buenos_Aires' });
};

/** "2026-12-07T18:00" (hora local del navegador) ↔ ISO con zona. */
export const aIso = (local: string) => (local ? new Date(local).toISOString() : null);
export function aLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Plazo de primera respuesta: forma e ícono además del color (regla visual de estados). */
export function ChipSla({ sla, ahora }: { sla: Sla; ahora?: Date }) {
  if (sla.estado === 'vencido') return <EstadoChip tipo="negativo">SLA vencido {tiempoRelativo(sla.venceEn, ahora)}</EstadoChip>;
  if (sla.estado === 'por_vencer') return <EstadoChip tipo="atencion">SLA: responder {tiempoRelativo(sla.venceEn, ahora)}</EstadoChip>;
  return <EstadoChip tipo="pendiente">Responder {tiempoRelativo(sla.venceEn, ahora)}</EstadoChip>;
}

export function ChipEtapa({ etapa }: { etapa: Pick<Etapa, 'nombre' | 'resultado'> }) {
  if (etapa.resultado === 'ganada') return <EstadoChip tipo="ganada">{etapa.nombre}</EstadoChip>;
  if (etapa.resultado === 'perdida') return <EstadoChip tipo="perdida">{etapa.nombre}</EstadoChip>;
  return <EstadoChip tipo="en-curso">{etapa.nombre}</EstadoChip>;
}

export function montoTexto(monto: string | null, moneda: string | null): string | null {
  if (!monto) return null;
  const n = Number(monto).toLocaleString('es-AR', { maximumFractionDigits: 0 });
  return `${moneda === 'USD' ? 'USD' : '$'} ${n}`;
}
