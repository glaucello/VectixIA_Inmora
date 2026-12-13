import 'server-only';
import type { DatosInmobiliaria, DatosMatriculado, Matriculado } from '@/dominio/inmobiliaria';
import { ejecutar, fila, filas, type Ejecutor } from './tipos';

/** Fila única (id = 1) de configuracion_inmobiliaria. Con `bloquear` serializa las ediciones. */
export async function datos(ex: Ejecutor, bloquear = false): Promise<DatosInmobiliaria> {
  const r = await fila<DatosInmobiliaria>(
    ex,
    `SELECT razon_social AS razonSocial, cuit, domicilio_legal AS domicilio, telefono, whatsapp, email_contacto AS email, texto_legal_pie AS textoLegal
       FROM configuracion_inmobiliaria WHERE id = 1${bloquear ? ' FOR UPDATE' : ''}`,
  );
  return r ?? { razonSocial: null, cuit: null, domicilio: null, telefono: null, whatsapp: null, email: null, textoLegal: null };
}

export async function guardar(ex: Ejecutor, d: DatosInmobiliaria, usuarioId: number): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE configuracion_inmobiliaria
        SET razon_social = ?, cuit = ?, domicilio_legal = ?, telefono = ?, whatsapp = ?, email_contacto = ?, texto_legal_pie = ?, actualizado_por = ?
      WHERE id = 1`,
    [d.razonSocial, d.cuit, d.domicilio, d.telefono, d.whatsapp, d.email, d.textoLegal, usuarioId],
  );
}

type FilaMatriculado = Omit<Matriculado, 'principal' | 'activo'> & { principal: number; activo: number };

/** El principal primero, después los activos por nombre. */
export async function matriculados(ex: Ejecutor): Promise<Matriculado[]> {
  const r = await filas<FilaMatriculado>(ex, 'SELECT id, nombre, matricula, colegio, jurisdiccion, principal, activo FROM matriculados ORDER BY activo DESC, principal DESC, nombre, id');
  return r.map((m) => ({ ...m, id: Number(m.id), principal: m.principal === 1, activo: m.activo === 1 }));
}

export async function quitarPrincipal(ex: Ejecutor, salvo: number): Promise<void> {
  await ejecutar(ex, 'UPDATE matriculados SET principal = 0 WHERE principal = 1 AND id <> ?', [salvo]);
}

export async function crearMatriculado(ex: Ejecutor, d: DatosMatriculado): Promise<number> {
  const r = await ejecutar(ex, 'INSERT INTO matriculados (nombre, matricula, colegio, jurisdiccion, principal, activo) VALUES (?, ?, ?, ?, ?, ?)', [
    d.nombre, d.matricula, d.colegio, d.jurisdiccion, d.principal ? 1 : 0, d.activo ? 1 : 0,
  ]);
  return r.insertId;
}

export async function editarMatriculado(ex: Ejecutor, id: number, d: DatosMatriculado): Promise<void> {
  await ejecutar(ex, 'UPDATE matriculados SET nombre = ?, matricula = ?, colegio = ?, jurisdiccion = ?, principal = ?, activo = ? WHERE id = ?', [
    d.nombre, d.matricula, d.colegio, d.jurisdiccion, d.principal ? 1 : 0, d.activo ? 1 : 0, id,
  ]);
}

/** Corredor matriculado que figura en los documentos (uno solo). */
export async function matriculadoPrincipal(ex: Ejecutor): Promise<{ nombre: string; matricula: string; colegio: string | null } | null> {
  return fila(ex, 'SELECT nombre, matricula, colegio FROM matriculados WHERE principal = 1 AND activo = 1 LIMIT 1');
}
