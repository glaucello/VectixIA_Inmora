import { UsuariosRoles } from '@/components/usuarios/UsuariosRoles';
import * as roles from '@/server/servicios/roles';
import { requerirSesionPagina } from '@/server/servicios/sesion';
import * as usuarios from '@/server/servicios/usuarios';

export const metadata = { title: 'Usuarios y roles' };

// Configuración → Usuarios y roles: el equipo, sus roles y qué puede hacer cada rol.
export default async function Pagina() {
  const u = await requerirSesionPagina('usuarios.gestionar');
  const [lista, listaRoles, permisos, sucursales] = await Promise.all([
    usuarios.listar(u),
    roles.listar(u),
    roles.catalogo(u),
    usuarios.listarSucursales(u),
  ]);
  return <UsuariosRoles yo={u.id} usuarios={lista} roles={listaRoles} permisos={permisos} sucursales={sucursales} />;
}
