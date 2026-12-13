// Datos de la inmobiliaria y corredores matriculados.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as datosRuta from '@/app/api/v1/inmobiliaria/route';
import * as altaRuta from '@/app/api/v1/inmobiliaria/matriculados/route';
import * as edicionRuta from '@/app/api/v1/inmobiliaria/matriculados/[id]/route';
import { contacto, matriculado } from '@/server/servicios/portal-busqueda';
import { consulta, sesionCon } from './ayudas';

type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let gerencia: Sesion;
let agente: Sesion;

const limpiar = async () => {
  await consulta('DELETE FROM matriculados');
  await consulta('UPDATE configuracion_inmobiliaria SET razon_social = NULL, cuit = NULL, domicilio_legal = NULL, telefono = NULL, whatsapp = NULL, email_contacto = NULL, texto_legal_pie = NULL, actualizado_por = NULL WHERE id = 1');
};

beforeAll(async () => {
  await limpiar();
  [admin, gerencia, agente] = [await sesionCon('admin'), await sesionCon('gerencia'), await sesionCon('agente')];
});
afterAll(limpiar);

const datos = { razonSocial: 'Prueba SRL', cuit: '30500010912', domicilio: 'Calle 1', telefono: '(0221) 444-5566', whatsapp: '221 15 444-5566', email: 'Info@Ejemplo.com', textoLegal: '' };
const persona = { nombre: 'Ana Pérez', matricula: '1234', colegio: 'CUCICBA', jurisdiccion: '', principal: false, activo: true };
const guardar = (s: Sesion, cuerpo: unknown) => s.nav.pedir(datosRuta.PUT, '/api/v1/inmobiliaria', { metodo: 'PUT', cuerpo });
const alta = (s: Sesion, cuerpo: unknown) => s.nav.pedir(altaRuta.POST, '/api/v1/inmobiliaria/matriculados', { cuerpo });
const editar = (id: number, cuerpo: unknown) => admin.nav.pedir(edicionRuta.PATCH as never, `/api/v1/inmobiliaria/matriculados/${id}`, { metodo: 'PATCH', cuerpo, params: { id: String(id) } });

describe('datos de la inmobiliaria', () => {
  it('solo los cambia quien tiene el permiso: gerencia los ve pero no los edita', async () => {
    for (const s of [gerencia, agente]) {
      expect((await guardar(s, datos)).estado).toBe(403);
      expect((await alta(s, persona)).estado).toBe(403);
    }
  });

  it('guarda normalizado, llega al portal y queda auditado', async () => {
    const r = await guardar(admin, datos);
    expect(r.estado).toBe(200);
    expect(r.datos.datos).toEqual({ ...datos, cuit: '30-50001091-2', whatsapp: '+5492214445566', email: 'info@ejemplo.com', textoLegal: null });
    expect(await contacto()).toEqual(r.datos.datos);
    const [a] = await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM auditoria WHERE accion = 'inmobiliaria.datos_editados' AND usuario_id = ?", [admin.id]);
    expect(Number(a!.n)).toBe(1);
  });

  it('un dato inválido responde 400 con el campo y no cambia nada', async () => {
    const r = await guardar(admin, { ...datos, cuit: '30-50001091-9', telefono: '1' });
    expect(r.estado).toBe(400);
    expect(r.datos.error.campos.map((c: { campo: string }) => c.campo).sort()).toEqual(['cuit', 'telefono']);
    expect((await contacto()).cuit).toBe('30-50001091-2');
  });

  it('corredores: siempre hay un solo principal mientras haya activos', async () => {
    const a = await alta(admin, persona);
    expect(a.estado).toBe(201);
    // El primero queda como principal aunque no se marque.
    expect((await matriculado())?.nombre).toBe('Ana Pérez');
    expect((await alta(admin, { ...persona, nombre: 'Otra', colegio: 'cucicba' })).datos.error.codigo).toBe('matricula_repetida');

    const b = await alta(admin, { ...persona, nombre: 'Beto Díaz', matricula: '99' });
    expect((await matriculado())?.nombre).toBe('Ana Pérez');
    // No se puede dejar sin principal mientras haya otro activo.
    expect((await editar(a.datos.id, { ...persona, principal: true, activo: false })).datos.error.codigo).toBe('falta_principal');
    expect((await editar(a.datos.id, persona)).datos.error.codigo).toBe('falta_principal');

    expect((await editar(b.datos.id, { ...persona, nombre: 'Beto Díaz', matricula: '99', principal: true })).estado).toBe(200);
    expect((await matriculado())?.nombre).toBe('Beto Díaz');
    expect((await editar(a.datos.id, { ...persona, activo: false })).estado).toBe(200);
    // El último activo sí se puede desactivar: no queda nadie para firmar.
    expect((await editar(b.datos.id, { ...persona, nombre: 'Beto Díaz', matricula: '99', principal: true, activo: false })).estado).toBe(200);
    expect(await matriculado()).toBeNull();
    expect((await editar(999999, persona)).estado).toBe(404);
  });

  it('dos altas a la vez no dejan dos principales', async () => {
    const r = await Promise.all([1, 2, 3].map((n) => alta(admin, { ...persona, matricula: `S${n}`, principal: true })));
    expect(r.map((x) => x.estado)).toEqual([201, 201, 201]);
    const f = await consulta("SELECT id FROM matriculados WHERE principal = 1 AND activo = 1");
    expect(f).toHaveLength(1);
  });
});
