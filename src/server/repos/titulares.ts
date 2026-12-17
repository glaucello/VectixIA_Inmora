import 'server-only';
import type { Titular } from '@/dominio/titulares';
import { ejecutar, filas, type Ejecutor } from './tipos';

interface FilaTitular {
  persona_id: number;
  nombre: string;
  apellido: string | null;
  email: string | null;
  telefono: string | null;
  porcentaje: string | null;
  principal: number;
  es_propietario: number | null;
  verificada: number | null;
}

export async function deLaPropiedad(ex: Ejecutor, propiedadId: number, paraActualizar = false): Promise<Titular[]> {
  const r = await filas<FilaTitular>(
    ex,
    `SELECT t.persona_id, p.nombre, p.apellido, p.email, p.telefono, t.porcentaje, t.principal,
            c.es_propietario, c.email_verificado_en IS NOT NULL AS verificada
       FROM propiedad_titulares t JOIN personas p ON p.id = t.persona_id
       LEFT JOIN cuentas_portal c ON c.persona_id = t.persona_id AND c.activa = 1 AND c.eliminado_en IS NULL
      WHERE t.propiedad_id = ?
      ORDER BY t.principal DESC, p.nombre, p.apellido${paraActualizar ? ' FOR UPDATE' : ''}`,
    [propiedadId],
  );
  return r.map((f) => ({
    personaId: f.persona_id,
    nombre: f.apellido ? `${f.nombre} ${f.apellido}` : f.nombre,
    contacto: [f.email, f.telefono].filter(Boolean).join(' · '),
    porcentaje: f.porcentaje === null ? null : Number(f.porcentaje),
    principal: f.principal === 1,
    tieneEmail: !!f.email,
    portal: f.es_propietario !== 1 ? 'no' : Number(f.verificada) === 1 ? 'activo' : 'invitado',
  }));
}

export async function agregar(ex: Ejecutor, propiedadId: number, d: { personaId: number; porcentaje: number | null; principal: boolean }): Promise<void> {
  await ejecutar(ex, 'INSERT INTO propiedad_titulares (propiedad_id, persona_id, porcentaje, principal) VALUES (?, ?, ?, ?)', [propiedadId, d.personaId, d.porcentaje, d.principal ? 1 : 0]);
}

export async function editar(ex: Ejecutor, propiedadId: number, personaId: number, d: { porcentaje: number | null; principal: boolean }): Promise<void> {
  await ejecutar(ex, 'UPDATE propiedad_titulares SET porcentaje = ?, principal = ? WHERE propiedad_id = ? AND persona_id = ?', [d.porcentaje, d.principal ? 1 : 0, propiedadId, personaId]);
}

export async function quitar(ex: Ejecutor, propiedadId: number, personaId: number): Promise<void> {
  await ejecutar(ex, 'DELETE FROM propiedad_titulares WHERE propiedad_id = ? AND persona_id = ?', [propiedadId, personaId]);
}

/** Deja un solo principal: el indicado o, si no hay ninguno, el primero por nombre. */
export async function fijarPrincipal(ex: Ejecutor, propiedadId: number, personaId: number | null): Promise<void> {
  if (personaId !== null) {
    await ejecutar(ex, 'UPDATE propiedad_titulares SET principal = (persona_id = ?) WHERE propiedad_id = ?', [personaId, propiedadId]);
    return;
  }
  const t = await deLaPropiedad(ex, propiedadId);
  if (t.length && !t.some((x) => x.principal)) await fijarPrincipal(ex, propiedadId, t[0]!.personaId);
}
