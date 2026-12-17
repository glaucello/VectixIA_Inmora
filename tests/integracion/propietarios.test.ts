// Fase 3, bloque 5: portal de propietarios. Acceso del titular desde la ficha, tablero con visitas
// (sin datos del interesado), alta desde el sitio con moderación, documentos privados y aviso al publicar.
import { beforeAll, describe, expect, it } from 'vitest';
import * as eventosRuta from '@/app/api/v1/portal/eventos/route';
import * as altaRuta from '@/app/api/v1/portal/mis-propiedades/route';
import * as docsDuenoRuta from '@/app/api/v1/portal/mis-propiedades/[codigo]/documentos/route';
import * as confirmarRuta from '@/app/api/v1/portal/recuperar/confirmar/route';
import * as personasRuta from '@/app/api/v1/personas/route';
import * as docRuta from '@/app/api/v1/propiedades/[id]/documentos/[docId]/route';
import * as estadoRuta from '@/app/api/v1/propiedades/[id]/estado/route';
import * as propiedadesRuta from '@/app/api/v1/propiedades/route';
import * as accesoRuta from '@/app/api/v1/propiedades/[id]/titulares/[personaId]/acceso/route';
import * as titularesRuta from '@/app/api/v1/propiedades/[id]/titulares/route';
import type { CuentaPortal } from '@/server/servicios/portal';
import { borrarDocumento, detalle, documentosEquipo, MAX_PENDIENTES_DUENO, misPropiedades, subirDocumento } from '@/server/servicios/propietarios';
import { sesionDesdeToken } from '@/server/servicios/sesion';
import { COOKIE_ACCESO } from '@/server/seguridad/cookies';
import { consulta, Navegador, sesionCon } from './ayudas';

type H = Parameters<Navegador['pedir']>[0];
type Sesion = Awaited<ReturnType<typeof sesionCon>>;
let admin: Sesion;
let depto: number;
let zona: number;
let n = 0;

const p = (params: Record<string, string | number>) => ({ params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
const unico = () => `${Date.now().toString(36)}${++n}`;
/** Teléfono distinto en cada corrida (las personas se deduplican por teléfono). */
const telefono = () => `221 ${String(Date.now() % 1e6).padStart(6, '0')}${++n % 10}`;
const PDF = Buffer.from('%PDF-1.4\n% prueba\n');

async function propiedad(calle = `Dueño ${unico()}`): Promise<{ id: number; codigo: string }> {
  const r = await admin.nav.pedir(propiedadesRuta.POST as H, '/api/v1/propiedades', {
    cuerpo: { tipoId: depto, ubicacionId: zona, calle, altura: '100', ambientes: 2, operaciones: [{ operacion: 'venta', precio: 90000, moneda: 'USD', periodo: 'total' }], amenities: [] },
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return r.datos;
}

async function titular(propiedadId: number, email: string | null): Promise<number> {
  const r = await admin.nav.pedir(personasRuta.POST as H, '/api/v1/personas', { cuerpo: { nombre: 'Rosa', apellido: `Dueña ${unico()}`, email, telefono: email ? null : telefono(), origen: 'otro' } });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const t = await admin.nav.pedir(titularesRuta.POST as H, `/api/v1/propiedades/${propiedadId}/titulares`, { cuerpo: { personaId: r.datos.id, porcentaje: null, principal: true }, ...p({ id: propiedadId }) });
  expect(t.estado, JSON.stringify(t.datos)).toBe(201);
  return r.datos.id;
}

const invitar = (propiedadId: number, personaId: number) =>
  admin.nav.pedir(accesoRuta.POST as H, `/api/v1/propiedades/${propiedadId}/titulares/${personaId}/acceso`, p({ id: propiedadId, personaId }));

/** Variables del último correo de esa plantilla al destinatario. */
async function ultimoCorreo(email: string, plantilla: string): Promise<Record<string, string> | null> {
  const [t] = await consulta<{ carga: unknown }>(
    `SELECT t.carga FROM trabajos t JOIN correos_enviados c ON c.id = JSON_EXTRACT(t.carga, '$.correoId')
      WHERE c.destinatario = ? AND JSON_UNQUOTE(JSON_EXTRACT(t.carga, '$.plantilla')) = ? ORDER BY t.id DESC LIMIT 1`,
    [email, plantilla],
  );
  if (!t) return null;
  return ((typeof t.carga === 'string' ? JSON.parse(t.carga) : t.carga) as { variables: Record<string, string> }).variables;
}

/** Titular invitado que eligió su contraseña: su navegador con sesión y su cuenta. */
async function dueno(propiedadId: number): Promise<{ nav: Navegador; cuenta: CuentaPortal; email: string }> {
  const email = `dueno${unico()}@ejemplo.com`;
  const personaId = await titular(propiedadId, email);
  expect((await invitar(propiedadId, personaId)).datos).toEqual({ resultado: 'invitada' });
  const v = await ultimoCorreo(email, 'propietario.invitacion');
  expect(v?.enlace).toContain('/portal/bienvenida#t=');
  const nav = new Navegador();
  const r = await nav.pedir(confirmarRuta.POST as H, '/api/v1/portal/recuperar/confirmar', { cuerpo: { token: v!.enlace!.split('#t=')[1], clave: 'clave-del-dueno-123' } });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  const [c] = await consulta<{ id: number }>('SELECT id FROM cuentas_portal WHERE email = ?', [email]);
  return { nav, email, cuenta: { id: c!.id, email, nombre: 'Rosa', personaId } };
}

beforeAll(async () => {
  admin = await sesionCon('admin');
  depto = (await consulta<{ id: number }>("SELECT id FROM tipos_propiedad WHERE clave = 'departamento'"))[0]!.id;
  zona = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE tipo = 'localidad' AND activa = 1 AND ruta LIKE '%Catamarca%' ORDER BY id DESC LIMIT 1"))[0]!.id;
});

describe('acceso del titular', () => {
  it('lo invita a elegir contraseña, ve solo sus propiedades y no se manda dos veces seguidas', async () => {
    const casa = await propiedad();
    const otra = await propiedad();
    const d = await dueno(casa.id);
    const [cuenta] = await consulta<{ es_propietario: number; verificada: number }>('SELECT es_propietario, email_verificado_en IS NOT NULL AS verificada FROM cuentas_portal WHERE id = ?', [d.cuenta.id]);
    expect(cuenta).toMatchObject({ es_propietario: 1, verificada: 1 });

    const lista = await d.nav.pedir(altaRuta.GET as H, '/api/v1/portal/mis-propiedades', { metodo: 'GET' });
    expect(lista.datos.propiedades.map((x: { codigo: string }) => x.codigo)).toEqual([casa.codigo]);
    await expect(detalle(d.cuenta, otra.codigo)).rejects.toMatchObject({ estado: 404 });

    // Ya tiene cuenta y contraseña: otra propiedad suya solo se le avisa (y no dos veces en un minuto).
    await admin.nav.pedir(titularesRuta.POST as H, `/api/v1/propiedades/${otra.id}/titulares`, { cuerpo: { personaId: d.cuenta.personaId, porcentaje: null, principal: true }, ...p({ id: otra.id }) });
    expect((await invitar(otra.id, d.cuenta.personaId)).datos).toEqual({ resultado: 'avisada' });
    expect((await ultimoCorreo(d.email, 'propietario.acceso'))?.enlace).toContain('/mi-cuenta#propiedades');
    expect((await invitar(otra.id, d.cuenta.personaId)).datos).toEqual({ resultado: 'reciente' });
    expect((await misPropiedades(d.cuenta)).length).toBe(2);
  });

  it('sin correo no se puede, y un correo de otra cuenta tampoco', async () => {
    const casa = await propiedad();
    const sinCorreo = await titular(casa.id, null);
    expect((await invitar(casa.id, sinCorreo)).estado).toBe(400);
    const d = await dueno(casa.id);
    const otra = await propiedad();
    const r = await admin.nav.pedir(personasRuta.POST as H, '/api/v1/personas', { cuerpo: { nombre: 'Homónimo', apellido: null, email: null, telefono: telefono(), origen: 'otro' } });
    await consulta('UPDATE personas SET email = ? WHERE id = ?', [d.email, r.datos.id]);
    await admin.nav.pedir(titularesRuta.POST as H, `/api/v1/propiedades/${otra.id}/titulares`, { cuerpo: { personaId: r.datos.id, porcentaje: null, principal: true }, ...p({ id: otra.id }) });
    expect((await invitar(otra.id, r.datos.id)).datos.error.codigo).toBe('correo_en_uso');
  });
});

describe('tablero del dueño', () => {
  it('muestra las visitas con la devolución visible y nunca quién visitó', async () => {
    const casa = await propiedad();
    const d = await dueno(casa.id);
    const tel = telefono();
    const interesadoId = (await admin.nav.pedir(personasRuta.POST as H, '/api/v1/personas', { cuerpo: { nombre: 'Interesado', apellido: `Curioso${unico()}`, email: null, telefono: tel, origen: 'otro' } })).datos.id as number;
    const [interesado] = await consulta<{ id: number; apellido: string }>('SELECT id, apellido FROM personas WHERE id = ?', [interesadoId]);
    const visita = (dias: number, estado: string, devolucion: string | null, visible: number) =>
      consulta(
        `INSERT INTO visitas (propiedad_id, persona_id, agente_id, inicio, fin, estado, devolucion_propietario, devolucion_visible, nota_interna)
         VALUES (?, ?, ?, UTC_TIMESTAMP() - INTERVAL ? DAY, UTC_TIMESTAMP() - INTERVAL ? DAY + INTERVAL 45 MINUTE, ?, ?, ?, 'Nota interna secreta')`,
        [casa.id, interesado!.id, admin.id, dias, dias, estado, devolucion, visible],
      );
    await visita(3, 'realizada', 'Le gustó la luz; el precio le pareció alto.', 1);
    await visita(2, 'realizada', 'Borrador que no se muestra', 0);
    await visita(400, 'realizada', 'Muy vieja', 1);

    const det = await detalle(d.cuenta, casa.codigo);
    expect(det.visitas).toHaveLength(2);
    expect(det.visitas.map((v) => v.devolucion)).toEqual([null, 'Le gustó la luz; el precio le pareció alto.']);
    const texto = JSON.stringify(det);
    expect(texto).not.toContain('Nota interna secreta');
    expect(texto).not.toContain(interesado!.apellido);
    expect(texto).not.toContain(tel);
    expect(Object.keys(det.visitas[0]!).sort()).toEqual(['devolucion', 'estado', 'inicio']);
    expect(det.rendimiento).toBeNull(); // nunca se publicó
  });

  it('sus propias vistas de la ficha no cuentan', async () => {
    const casa = await propiedad();
    const d = await dueno(casa.id);
    await admin.nav.pedir(estadoRuta.POST as H, `/api/v1/propiedades/${casa.id}/estado`, { cuerpo: { estado: 'activa' }, ...p({ id: casa.id }) });
    const antes = await consulta<{ n: number }>('SELECT COUNT(*) AS n FROM eventos_portal WHERE propiedad_id = ?', [casa.id]);
    expect((await d.nav.pedir(eventosRuta.POST as H, '/api/v1/portal/eventos', { cuerpo: { tipo: 'vista_ficha', propiedadId: casa.id } })).estado).toBe(204);
    expect(await consulta('SELECT COUNT(*) AS n FROM eventos_portal WHERE propiedad_id = ?', [casa.id])).toEqual(antes);
    await new Navegador().pedir(eventosRuta.POST as H, '/api/v1/portal/eventos', { cuerpo: { tipo: 'vista_ficha', propiedadId: casa.id }, cabeceras: { 'user-agent': 'Mozilla/5.0 Firefox/130' } });
    expect(Number((await consulta<{ n: number }>('SELECT COUNT(*) AS n FROM eventos_portal WHERE propiedad_id = ?', [casa.id]))[0]!.n)).toBe(Number(antes[0]!.n) + 1);
  });
});

describe('Publicá tu propiedad', () => {
  const alta = (nav: Navegador, extra: Record<string, unknown> = {}) =>
    nav.pedir(altaRuta.POST as H, '/api/v1/portal/mis-propiedades', {
      cuerpo: {
        operacion: 'venta',
        tipoId: depto,
        ubicacionId: zona,
        calle: 'Av. Esquiú',
        altura: '742',
        piso: '2',
        depto: 'A',
        ambientes: 3,
        dormitorios: 2,
        banos: 1,
        cocheras: null,
        supCubierta: 70,
        supTotal: 75,
        antiguedad: 10,
        amenities: [],
        preferencia: 'tasar',
        precio: null,
        moneda: 'USD',
        expensas: 45000,
        descripcion: 'Luminoso, al frente.',
        telefono: '383 444-5566',
        ...extra,
      },
    });

  it('queda en revisión con el dueño como titular, abre la captación y avisa del duplicado', async () => {
    const casa = await propiedad();
    const d = await dueno(casa.id);
    const sinSesion = await alta(new Navegador());
    expect(sinSesion.estado).toBe(401);

    const r1 = await alta(d.nav);
    expect(r1.estado, JSON.stringify(r1.datos)).toBe(201);
    const [p1] = await consulta<{ id: number; estado: string; origen: string; cuenta_portal_id: number; captador_id: number | null; responsable_id: number | null }>(
      'SELECT id, estado, origen, cuenta_portal_id, captador_id, responsable_id FROM propiedades WHERE codigo = ?',
      [r1.datos.codigo],
    );
    expect(p1).toMatchObject({ estado: 'pendiente_tasacion', origen: 'portal_propietario', cuenta_portal_id: d.cuenta.id });
    expect(p1!.captador_id).toBe(p1!.responsable_id);
    expect(await consulta('SELECT persona_id FROM propiedad_titulares WHERE propiedad_id = ?', [p1!.id])).toEqual([{ persona_id: d.cuenta.personaId }]);
    const [op] = await consulta<{ precio: string | null }>('SELECT precio FROM propiedad_operaciones WHERE propiedad_id = ?', [p1!.id]);
    expect(op!.precio).toBeNull();
    const [opor] = await consulta<{ embudo: string; operacion: string; tipo: string; mensaje: string }>(
      `SELECT e.clave AS embudo, o.operacion, c.tipo, c.mensaje FROM consultas c JOIN oportunidades o ON o.id = c.oportunidad_id JOIN embudos e ON e.id = o.embudo_id WHERE c.propiedad_id = ?`,
      [p1!.id],
    );
    expect(opor).toMatchObject({ embudo: 'captacion', operacion: 'venta', tipo: 'alta_propietario' });
    expect(opor!.mensaje).toContain('Pide que se la tasemos');
    expect(opor!.mensaje).not.toContain('Ojo');

    // La misma dirección escrita distinto: se carga igual, pero el equipo ve el aviso.
    const r2 = await alta(d.nav, { calle: 'esquiu', depto: 'a', preferencia: 'propio', precio: 98000 });
    expect(r2.estado).toBe(201);
    const [c2] = await consulta<{ mensaje: string; estado: string }>(
      'SELECT c.mensaje, p.estado FROM consultas c JOIN propiedades p ON p.id = c.propiedad_id WHERE p.codigo = ?',
      [r2.datos.codigo],
    );
    expect(c2!.estado).toBe('pendiente_revision');
    expect(c2!.mensaje).toContain(`Ojo: ya hay otra propiedad con esa dirección (${r1.datos.codigo})`);
    expect(c2!.mensaje).toContain('Propone USD 98.000');

    // Tope de pendientes a la vez.
    for (let i = (await consulta<{ n: number }>("SELECT COUNT(*) AS n FROM propiedades WHERE cuenta_portal_id = ? AND estado LIKE 'pendiente%'", [d.cuenta.id]))[0]!.n; i < MAX_PENDIENTES_DUENO; i++) {
      expect((await alta(d.nav, { altura: String(800 + i) })).estado).toBe(201);
    }
    expect((await alta(d.nav, { altura: '999' })).estado).toBe(429);
  });

  it('rechaza datos que no cierran', async () => {
    const casa = await propiedad();
    const d = await dueno(casa.id);
    const sinPrecio = await alta(d.nav, { preferencia: 'propio', precio: null });
    expect(sinPrecio.estado).toBe(400);
    expect(sinPrecio.datos.error.campos).toEqual([{ campo: 'precio', mensaje: expect.any(String) }]);
    expect((await alta(d.nav, { captadorId: admin.id })).estado).toBe(400);
    const provincia = (await consulta<{ id: number }>("SELECT id FROM ubicaciones WHERE tipo = 'provincia' LIMIT 1"))[0]!.id;
    expect((await alta(d.nav, { ubicacionId: provincia })).datos.error.codigo).toBe('ubicacion_invalida');
  });

  it('al publicarla por primera vez se avisa al dueño', async () => {
    const casa = await propiedad();
    const d = await dueno(casa.id);
    expect(await ultimoCorreo(d.email, 'propietario.publicada')).toBeNull();
    await admin.nav.pedir(estadoRuta.POST as H, `/api/v1/propiedades/${casa.id}/estado`, { cuerpo: { estado: 'activa' }, ...p({ id: casa.id }) });
    expect((await ultimoCorreo(d.email, 'propietario.publicada'))?.enlace).toContain(`/mi-cuenta/propiedades/${casa.codigo}`);
  });
});

describe('documentos privados', () => {
  it('el dueño y el equipo los comparten; el dueño solo borra los suyos', async () => {
    const casa = await propiedad();
    const d = await dueno(casa.id);
    const intruso = await dueno(await propiedad().then((x) => x.id));
    const u = await sesionDesdeToken(admin.nav.cookies.get(COOKIE_ACCESO));

    const form = new FormData();
    form.set('tipo', 'escritura');
    form.set('archivo', new File([PDF], 'Escritura Ñandú.pdf', { type: 'application/pdf' }));
    const subida = await d.nav.pedir(docsDuenoRuta.POST as H, `/api/v1/portal/mis-propiedades/${casa.codigo}/documentos`, { formulario: form, ...p({ codigo: casa.codigo }) });
    expect(subida.estado, JSON.stringify(subida.datos)).toBe(201);
    expect(subida.datos.documento).toMatchObject({ nombre: 'Escritura Ñandú.pdf', tipo: 'escritura', propio: true });

    // Un HTML disfrazado de PDF no entra.
    await expect(subirDocumento({ cuenta: d.cuenta }, casa.id, { tipo: 'otro', nombre: 'x.pdf', datos: Buffer.from('<html>') }, null)).rejects.toMatchObject({ codigo: 'tipo_archivo' });
    // Otro dueño no puede subir ni ver.
    await expect(subirDocumento({ cuenta: intruso.cuenta }, casa.id, { tipo: 'otro', nombre: 'x.pdf', datos: PDF }, null)).rejects.toMatchObject({ estado: 404 });

    const delEquipo = await subirDocumento({ usuario: u! }, casa.id, { tipo: 'expensas', nombre: 'expensas.pdf', datos: PDF }, null);
    const equipo = await documentosEquipo(u!, casa.id);
    expect(equipo.documentos.map((x) => [x.nombre, x.deDueno])).toEqual([
      ['expensas.pdf', false],
      ['Escritura Ñandú.pdf', true],
    ]);
    const bajada = await admin.nav.pedir(docRuta.GET as H, `/api/v1/propiedades/${casa.id}/documentos/${subida.datos.documento.id}`, { metodo: 'GET', ...p({ id: casa.id, docId: subida.datos.documento.id }) });
    expect(bajada.estado).toBe(200);
    expect(bajada.res.headers.get('content-type')).toBe('application/pdf');
    expect(bajada.res.headers.get('content-disposition')).toContain("filename*=UTF-8''Escritura%20%C3%91and%C3%BA.pdf");

    await expect(borrarDocumento({ cuenta: d.cuenta }, casa.id, delEquipo.id, null)).rejects.toMatchObject({ estado: 403 });
    await borrarDocumento({ cuenta: d.cuenta }, casa.id, subida.datos.documento.id, null);
    const det = await detalle(d.cuenta, casa.codigo);
    expect(det.documentos.map((x) => [x.nombre, x.propio])).toEqual([['expensas.pdf', false]]);
    expect(JSON.stringify(det.documentos)).not.toContain('documentos/');
  });
});
