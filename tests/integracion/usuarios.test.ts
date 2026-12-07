// Configuración → Usuarios y roles: invitar, editar, desactivar, restablecer y roles editables.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as login from '@/app/api/v1/auth/login/route';
import * as rolesRuta from '@/app/api/v1/roles/route';
import * as rolRuta from '@/app/api/v1/roles/[id]/route';
import * as usuariosRuta from '@/app/api/v1/usuarios/route';
import * as usuarioRuta from '@/app/api/v1/usuarios/[id]/route';
import * as activoRuta from '@/app/api/v1/usuarios/[id]/activo/route';
import * as restablecerRuta from '@/app/api/v1/usuarios/[id]/restablecer/route';
import * as yo from '@/app/api/v1/yo/route';
import { consulta, Navegador, sesionCon, usuarioNuevo } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;

beforeAll(async () => {
  admin = await sesionCon('admin');
});

const p = (id: number) => ({ params: { id: String(id) } });
let n = 0;
const datos = (extra: Record<string, unknown> = {}) => ({
  nombre: 'Lucía Fernández',
  email: `equipo${Date.now()}_${++n}@ejemplo.com`,
  telefono: null,
  matricula: null,
  sucursalId: 1,
  roles: ['agente'],
  ...extra,
});
const invitar = (d: Record<string, unknown>, s = admin) => s.nav.pedir(usuariosRuta.POST, '/api/v1/usuarios', { cuerpo: d });
const editar = (id: number, d: Record<string, unknown>, s = admin) =>
  s.nav.pedir(usuarioRuta.PATCH as never, `/api/v1/usuarios/${id}`, { metodo: 'PATCH', cuerpo: d, ...p(id) });
const activo = (id: number, a: boolean, s = admin) => s.nav.pedir(activoRuta.POST as never, `/api/v1/usuarios/${id}/activo`, { cuerpo: { activo: a }, ...p(id) });
const restablecer = (id: number, s = admin) => s.nav.pedir(restablecerRuta.POST as never, `/api/v1/usuarios/${id}/restablecer`, p(id));
const lista = async () => (await admin.nav.pedir(usuariosRuta.GET, '/api/v1/usuarios', { metodo: 'GET' })).datos.usuarios as { id: number; estado: string; roles: string[]; email: string }[];
const ingresar = (email: string, clave: string) => new Navegador().pedir(login.POST, '/api/v1/auth/login', { cuerpo: { email, clave } });

describe('usuarios', () => {
  it('invitar con varios roles devuelve una contraseña temporal que obliga a elegir la propia', async () => {
    const d = datos({ roles: ['agente', 'tasador'], email: `Mayusculas${Date.now()}@Ejemplo.com` });
    const r = await invitar(d);
    expect(r.estado).toBe(201);
    expect(r.datos.claveTemporal).toMatch(/^[a-zA-Z2-9]{4}(-[a-zA-Z2-9]{4}){3}$/);
    const u = (await lista()).find((x) => x.id === r.datos.id)!;
    expect(u.email).toBe(d.email.toLowerCase());
    expect([u.estado, u.roles]).toEqual(['invitado', ['agente', 'tasador']]);
    expect((await ingresar(u.email, r.datos.claveTemporal)).datos).toEqual({ siguiente: 'cambiar-clave' });
    // La contraseña se guarda con hash, nunca en claro.
    const [f] = await consulta<{ password_hash: string }>('SELECT password_hash FROM usuarios WHERE id = ?', [r.datos.id]);
    expect(f!.password_hash).not.toContain(r.datos.claveTemporal);
  });

  it('rechaza correo repetido, roles vacíos, desconocidos o de soporte', async () => {
    const d = datos();
    expect((await invitar(d)).estado).toBe(201);
    expect((await invitar(d)).datos.error.codigo).toBe('email_existente');
    expect((await invitar(datos({ roles: [] }))).estado).toBe(400);
    expect((await invitar(datos({ roles: ['inexistente'] }))).datos.error.codigo).toBe('rol_desconocido');
    expect((await invitar(datos({ roles: ['soporte'] }))).datos.error.codigo).toBe('rol_no_asignable');
    expect((await invitar(datos({ sucursalId: 999 }))).datos.error.codigo).toBe('sucursal_desconocida');
    expect((await invitar(datos({ email: 'no-es-correo' }))).estado).toBe(400);
  });

  it('cambiar los roles rige en el próximo pedido de esa persona', async () => {
    const s = await sesionCon('agente');
    const permisos = async () => ((await s.nav.pedir(yo.GET as never, '/api/v1/yo', { metodo: 'GET' })).datos.permisos as { permiso: string }[]).map((x) => x.permiso);
    expect(await permisos()).not.toContain('tasaciones.gestionar');
    const [f] = await consulta<{ email: string; nombre: string }>('SELECT email, nombre FROM usuarios WHERE id = ?', [s.id]);
    expect((await editar(s.id, datos({ email: f!.email, nombre: f!.nombre, roles: ['agente', 'tasador'] }))).estado).toBe(200);
    expect(await permisos()).toContain('tasaciones.gestionar');
  });

  it('nadie se quita el rol de admin ni se desactiva a sí mismo', async () => {
    const [f] = await consulta<{ email: string }>('SELECT email FROM usuarios WHERE id = ?', [admin.id]);
    expect((await editar(admin.id, datos({ email: f!.email, roles: ['gerencia'] }))).datos.error.codigo).toBe('propio');
    expect((await activo(admin.id, false)).datos.error.codigo).toBe('propio');
    expect((await restablecer(admin.id)).datos.error.codigo).toBe('propio');
  });

  it('desactivar corta las sesiones al instante; reactivar devuelve el acceso', async () => {
    const s = await sesionCon('agente');
    const estado = async () => (await s.nav.pedir(yo.GET as never, '/api/v1/yo', { metodo: 'GET' })).estado;
    expect(await estado()).toBe(200);
    expect((await activo(s.id, false)).estado).toBe(200);
    expect(await estado()).toBe(401);
    expect((await ingresar(s.email, s.clave)).estado).not.toBe(200);
    expect((await activo(s.id, true)).estado).toBe(200);
    expect((await ingresar(s.email, s.clave)).estado).toBe(200);
  });

  it('restablecer el acceso: contraseña temporal nueva, segundo factor de cero y sesiones cerradas', async () => {
    const s = await sesionCon('agente');
    const r = await restablecer(s.id);
    expect(r.estado).toBe(200);
    expect((await s.nav.pedir(yo.GET as never, '/api/v1/yo', { metodo: 'GET' })).estado).toBe(401);
    expect((await ingresar(s.email, s.clave)).estado).not.toBe(200);
    expect((await ingresar(s.email, r.datos.claveTemporal)).datos).toEqual({ siguiente: 'cambiar-clave' });
    const [f] = await consulta<{ mfa_activo: number }>('SELECT mfa_activo FROM usuarios WHERE id = ?', [s.id]);
    expect(f!.mfa_activo).toBe(0);
  });

  it('las cuentas de soporte de VectixIA no se editan ni se restablecen, pero se pueden desactivar', async () => {
    const sop = await usuarioNuevo('soporte');
    await consulta('UPDATE usuarios SET es_soporte = 1 WHERE id = ?', [sop.id]);
    expect((await editar(sop.id, datos({ roles: ['agente'] }))).datos.error.codigo).toBe('soporte');
    expect((await restablecer(sop.id)).datos.error.codigo).toBe('soporte');
    expect((await activo(sop.id, false)).estado).toBe(200);
  });

  it('las acciones quedan en la auditoría', async () => {
    const { datos: d } = await invitar(datos());
    const a = await consulta<{ accion: string; usuario_id: number }>("SELECT accion, usuario_id FROM auditoria WHERE entidad = 'usuario' AND entidad_id = ?", [d.id]);
    expect(a).toEqual([{ accion: 'usuario.invitar', usuario_id: admin.id }]);
  });
});

describe('nunca queda la inmobiliaria sin administrador', () => {
  // Otros admins activos de la batería se apagan un momento para que el de prueba sea el único.
  let apagados: number[] = [];
  afterAll(async () => {
    if (apagados.length) await consulta(`UPDATE usuarios SET activo = 1 WHERE id IN (${apagados.map(() => '?').join(',')})`, apagados);
  });

  it('un gestor de usuarios (rol propio) no puede quitarle el rol ni desactivar al último admin', async () => {
    const rol = await admin.nav.pedir(rolesRuta.POST, '/api/v1/roles', {
      cuerpo: { nombre: `Gestor de equipo ${Date.now()}`, descripcion: null, permisos: [{ permiso: 'usuarios.gestionar', alcance: 'todos' }] },
    });
    expect(rol.estado).toBe(201);
    const [{ clave }] = (await consulta<{ clave: string }>('SELECT clave FROM roles WHERE id = ?', [rol.datos.id])) as [{ clave: string }];
    const gestor = await sesionCon(clave);
    const unico = await usuarioNuevo('admin');
    const otros = await consulta<{ id: number }>(
      "SELECT DISTINCT u.id FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id = u.id JOIN roles r ON r.id = ur.rol_id WHERE r.clave = 'admin' AND u.activo = 1 AND u.id <> ?",
      [unico.id],
    );
    apagados = otros.map((o) => Number(o.id));
    await consulta(`UPDATE usuarios SET activo = 0 WHERE id IN (${apagados.map(() => '?').join(',')})`, apagados);

    expect((await editar(unico.id, datos({ email: unico.email, roles: ['gerencia'] }), gestor)).datos.error.codigo).toBe('ultimo_admin');
    expect((await activo(unico.id, false, gestor)).datos.error.codigo).toBe('ultimo_admin');
  });
});

describe('roles', () => {
  const crear = (cuerpo: Record<string, unknown>) => admin.nav.pedir(rolesRuta.POST, '/api/v1/roles', { cuerpo });
  const editarRol = (id: number, cuerpo: Record<string, unknown>) => admin.nav.pedir(rolRuta.PATCH as never, `/api/v1/roles/${id}`, { metodo: 'PATCH', cuerpo, ...p(id) });
  const borrarRol = (id: number) => admin.nav.pedir(rolRuta.DELETE as never, `/api/v1/roles/${id}`, { metodo: 'DELETE', ...p(id) });
  const rolPorClave = async (clave: string) => Number((await consulta<{ id: number }>('SELECT id FROM roles WHERE clave = ?', [clave]))[0]!.id);
  const permisosDe = async (id: number) => consulta<{ permiso: string; alcance: string }>('SELECT permiso_clave AS permiso, alcance FROM rol_permisos WHERE rol_id = ? ORDER BY permiso_clave', [id]);

  it('un rol propio guarda sus permisos; el alcance solo aplica donde tiene sentido', async () => {
    const r = await crear({
      nombre: 'Agente júnior',
      descripcion: 'Solo sus propiedades',
      permisos: [
        { permiso: 'propiedades.ver', alcance: 'propios' },
        { permiso: 'reportes.ver', alcance: 'propios' },
      ],
    });
    expect(r.estado).toBe(201);
    expect(await permisosDe(r.datos.id)).toEqual([
      { permiso: 'propiedades.ver', alcance: 'propios' },
      { permiso: 'reportes.ver', alcance: 'todos' },
    ]);
    const [f] = await consulta<{ clave: string; de_sistema: number }>('SELECT clave, de_sistema FROM roles WHERE id = ?', [r.datos.id]);
    expect(f).toEqual({ clave: 'agente-junior', de_sistema: 0 });
    expect((await crear({ nombre: 'Agente júnior', descripcion: null, permisos: [] })).datos.error.codigo).toBe('nombre_repetido');
    expect((await crear({ nombre: 'Raro', descripcion: null, permisos: [{ permiso: 'todo.hacer', alcance: 'todos' }] })).datos.error.codigo).toBe('permiso_desconocido');
  });

  it('admin y soporte no se editan; los demás roles del sistema sí (sin cambiar el nombre)', async () => {
    expect((await editarRol(await rolPorClave('admin'), { nombre: 'Admin', descripcion: null, permisos: [] })).datos.error.codigo).toBe('rol_fijo');
    expect((await editarRol(await rolPorClave('soporte'), { nombre: 'Soporte', descripcion: null, permisos: [] })).datos.error.codigo).toBe('rol_fijo');
    const id = await rolPorClave('administracion');
    const antes = await permisosDe(id);
    expect((await editarRol(id, { nombre: 'Otro nombre', descripcion: null, permisos: [...antes, { permiso: 'auditoria.ver', alcance: 'todos' }] })).estado).toBe(200);
    expect((await permisosDe(id)).map((x) => x.permiso)).toContain('auditoria.ver');
    const [f] = await consulta<{ nombre: string }>('SELECT nombre FROM roles WHERE id = ?', [id]);
    expect(f!.nombre).toBe('Administración');
    // Se deja como estaba: la matriz de seguridad lee estos permisos.
    expect((await editarRol(id, { nombre: 'Administración', descripcion: null, permisos: antes })).estado).toBe(200);
    expect(await permisosDe(id)).toEqual(antes);
  });

  it('un rol en uso o del sistema no se borra; uno propio sin personas, sí', async () => {
    expect((await borrarRol(await rolPorClave('agente'))).datos.error.codigo).toBe('rol_sistema');
    const r = await crear({ nombre: `Temporal ${Date.now()}`, descripcion: null, permisos: [] });
    const [{ clave }] = (await consulta<{ clave: string }>('SELECT clave FROM roles WHERE id = ?', [r.datos.id])) as [{ clave: string }];
    const u = await usuarioNuevo(clave);
    expect((await borrarRol(r.datos.id)).datos.error.codigo).toBe('rol_en_uso');
    await consulta('DELETE FROM usuario_roles WHERE usuario_id = ?', [u.id]);
    expect((await borrarRol(r.datos.id)).estado).toBe(200);
  });

  it('el agente no ve ni toca usuarios ni roles', async () => {
    const ag = await sesionCon('agente');
    expect((await ag.nav.pedir(usuariosRuta.GET, '/api/v1/usuarios', { metodo: 'GET' })).estado).toBe(403);
    expect((await ag.nav.pedir(rolesRuta.POST, '/api/v1/roles', { cuerpo: { nombre: 'x', descripcion: null, permisos: [] } })).estado).toBe(403);
  });
});
