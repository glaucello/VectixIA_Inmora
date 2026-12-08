import { OPERACIONES_OPORTUNIDAD, type ClaveEmbudo, type OperacionOportunidad } from '@/dominio/crm';
import { tablero } from '@/server/servicios/oportunidades';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { Tablero } from '@/components/crm/Tablero';

const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim().slice(0, 80) : '');

/** Página de un embudo (servidor): lee los filtros de la dirección, tolerante a valores raros. */
export async function PaginaTablero({ embudo, searchParams }: { embudo: ClaveEmbudo; searchParams: Record<string, string | string[] | undefined> }) {
  const u = await requerirSesionPagina('oportunidades.ver');
  const q = texto(searchParams.q);
  const op = texto(searchParams.op);
  const resp = texto(searchParams.resp);
  const operacion = (OPERACIONES_OPORTUNIDAD as readonly string[]).includes(op) ? (op as OperacionOportunidad) : null;
  const responsableId = /^\d{1,10}$/.test(resp) ? Number(resp) : null;
  const datos = await tablero(u, embudo, { q: q || null, operacion, responsableId });
  return <Tablero datos={datos} filtros={{ q, op: operacion ?? '', resp: responsableId ? String(responsableId) : '', mias: false }} usuarioId={u.id} />;
}
