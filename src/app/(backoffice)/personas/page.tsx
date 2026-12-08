import { ListaPersonas } from '@/components/crm/ListaPersonas';
import { POR_PAGINA_PERSONAS } from '@/dominio/crm';
import { alcanceDe, tienePermiso } from '@/dominio/permisos';
import { equipo, listar } from '@/server/servicios/personas';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export const metadata = { title: 'Personas' };

const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim().slice(0, 80) : '');

// Interesados, propietarios y colegas con su responsable y su última actividad.
export default async function Pagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const u = await requerirSesionPagina('personas.ver');
  const sp = await searchParams;
  const q = texto(sp.q);
  const resp = texto(sp.resp);
  const pag = texto(sp.pagina);
  const responsableId = /^\d{1,10}$/.test(resp) ? Number(resp) : null;
  const pagina = /^\d{1,5}$/.test(pag) ? Math.max(1, Number(pag)) : 1;
  const [lista, gente] = await Promise.all([listar(u, { q: q || null, responsableId, pagina }), equipo(u)]);
  return (
    <ListaPersonas
      filas={lista.filas}
      total={lista.total}
      paginas={Math.max(1, Math.ceil(lista.total / POR_PAGINA_PERSONAS))}
      filtros={{ q, resp: responsableId ? String(responsableId) : '', pagina }}
      equipo={gente}
      puedeCrear={tienePermiso(u, 'personas.editar')}
      puedeAsignar={alcanceDe(u, 'personas.editar') !== 'propios'}
      verEquipo={alcanceDe(u, 'personas.ver') !== 'propios'}
    />
  );
}
