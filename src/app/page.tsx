import { redirect } from 'next/navigation';
import { inicioPara } from '@/server/servicios/permisos';
import { requerirSesionPagina } from '@/server/servicios/sesion';

export default async function Inicio() {
  const u = await requerirSesionPagina();
  redirect(inicioPara(u));
}
