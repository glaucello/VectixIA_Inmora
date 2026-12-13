import type { ItemMenu } from '@/components/shell/Navegacion';
import { tienePermiso, type PermisosEfectivos } from '@/dominio/permisos';

// Menú del backoffice (bocetos aprobados, fase0/pantallas). Se arma según los permisos solo por
// comodidad: el acceso real lo vuelve a verificar cada página y cada endpoint.
export function menuPara(u: { permisos: PermisosEfectivos }): ItemMenu[] {
  const items: (ItemMenu & { visible: boolean })[] = [
    { href: '/panel', etiqueta: 'Panel', corta: 'Panel', icono: 'panel', visible: true },
    { href: '/hoy', etiqueta: 'Mi día', corta: 'Mi día', icono: 'hoy', visible: tienePermiso(u, 'visitas.gestionar') },
    { href: '/propiedades', etiqueta: 'Propiedades', corta: 'Propiedades', icono: 'propiedades', visible: tienePermiso(u, 'propiedades.ver') },
    { href: '/demanda', etiqueta: 'Embudo de demanda', corta: 'Demanda', icono: 'demanda', visible: tienePermiso(u, 'oportunidades.ver') },
    { href: '/captacion', etiqueta: 'Embudo de captación', corta: 'Captación', icono: 'captacion', visible: tienePermiso(u, 'oportunidades.ver') },
    { href: '/agenda', etiqueta: 'Agenda', corta: 'Agenda', icono: 'agenda', visible: tienePermiso(u, 'visitas.gestionar') },
    { href: '/tasaciones', etiqueta: 'Tasaciones', corta: 'Tasaciones', icono: 'tasaciones', visible: tienePermiso(u, 'tasaciones.gestionar') },
    { href: '/personas', etiqueta: 'Personas', corta: 'Personas', icono: 'personas', visible: tienePermiso(u, 'personas.ver') },
    { href: '/asignacion', etiqueta: 'Asignación y plazos', corta: 'Asignación', icono: 'asignacion', soloEscritorio: true, visible: tienePermiso(u, 'crm.reglas') },
    { href: '/integraciones', etiqueta: 'Integraciones', corta: 'Integraciones', icono: 'integraciones', soloEscritorio: true, visible: tienePermiso(u, 'integraciones.gestionar') },
    { href: '/inmobiliaria', etiqueta: 'Inmobiliaria', corta: 'Inmobiliaria', icono: 'inmobiliaria', soloEscritorio: true, visible: tienePermiso(u, 'configuracion.ver') },
    { href: '/marca', etiqueta: 'Identidad de marca', corta: 'Marca', icono: 'marca', soloEscritorio: true, visible: tienePermiso(u, 'marca.editar') },
    { href: '/maestros', etiqueta: 'Maestros y dólar', corta: 'Maestros', icono: 'maestros', soloEscritorio: true, visible: tienePermiso(u, 'maestros.editar') },
    { href: '/usuarios', etiqueta: 'Usuarios y roles', corta: 'Usuarios', icono: 'usuarios', soloEscritorio: true, visible: tienePermiso(u, 'usuarios.gestionar') },
  ];
  return items.filter((i) => i.visible).map(({ visible: _v, ...i }) => i);
}
