import { Agenda } from '@/components/agenda/Agenda';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import { agenda } from '@/server/servicios/visitas';

export const metadata = { title: 'Agenda' };

const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim().slice(0, 20) : '');

// Agenda de visitas: la semana (?desde=AAAA-MM-DD) de cada uno o, con alcance mayor, de todo el equipo (?agente=ID).
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const u = await requerirSesionPagina('visitas.gestionar');
  const sp = await searchParams;
  const agente = texto(sp.agente);
  const d = await agenda(u, { desde: texto(sp.desde) || null, agenteId: /^\d{1,10}$/.test(agente) ? Number(agente) : null });
  const visita = texto(sp.visita);
  return <Agenda key={visita} d={d} usuarioId={u.id} ahoraIso={new Date().toISOString()} abrirId={/^\d{1,15}$/.test(visita) ? Number(visita) : null} />;
}
