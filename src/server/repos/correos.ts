import 'server-only';
import { ejecutar, fila, type Ejecutor } from './tipos';

export interface SmtpFila {
  servidor: string | null;
  puerto: number;
  seguro: number;
  usuario: string | null;
  clave: Buffer | null;
  remitente_email: string | null;
  remitente_nombre: string | null;
}

export async function smtp(ex: Ejecutor): Promise<SmtpFila> {
  return (await fila<SmtpFila>(ex, 'SELECT servidor, puerto, seguro, usuario, clave, remitente_email, remitente_nombre FROM configuracion_smtp WHERE id = 1'))!;
}

export interface SmtpEstado extends SmtpFila {
  ultimo_estado: 'sin_probar' | 'ok' | 'error';
  ultimo_resultado: string | null;
  ultimo_intento: Date | null;
}

export async function smtpConEstado(ex: Ejecutor): Promise<SmtpEstado> {
  const r = await fila<SmtpEstado>(ex, 'SELECT servidor, puerto, seguro, usuario, clave, remitente_email, remitente_nombre, ultimo_estado, ultimo_resultado, ultimo_intento FROM configuracion_smtp WHERE id = 1');
  return { ...r!, puerto: Number(r!.puerto) };
}

/** clave: undefined = no tocar la guardada; null = borrarla. Guardar deja la conexión "sin probar". */
export async function guardarSmtp(
  ex: Ejecutor,
  d: { servidor: string | null; puerto: number; seguro: boolean; usuario: string | null; clave?: Buffer | null; remitenteEmail: string | null; remitenteNombre: string | null },
): Promise<void> {
  const sets = ['servidor = ?', 'puerto = ?', 'seguro = ?', 'usuario = ?', 'remitente_email = ?', 'remitente_nombre = ?', "ultimo_estado = 'sin_probar'", 'ultimo_resultado = NULL'];
  const vals: unknown[] = [d.servidor, d.puerto, d.seguro ? 1 : 0, d.usuario, d.remitenteEmail, d.remitenteNombre];
  if (d.clave !== undefined) {
    sets.push('clave = ?');
    vals.push(d.clave);
  }
  await ejecutar(ex, `UPDATE configuracion_smtp SET ${sets.join(', ')} WHERE id = 1`, vals);
}

export async function registrarResultadoSmtp(ex: Ejecutor, ok: boolean, detalle: string): Promise<void> {
  await ejecutar(ex, 'UPDATE configuracion_smtp SET ultimo_estado = ?, ultimo_resultado = ?, ultimo_intento = UTC_TIMESTAMP(3) WHERE id = 1', [
    ok ? 'ok' : 'error',
    detalle.slice(0, 255),
  ]);
}

/** Asunto y texto propios de la inmobiliaria para una plantilla, si los cargó. */
export async function plantillaGuardada(ex: Ejecutor, clave: string): Promise<{ asunto: string; cuerpo: string } | null> {
  return fila(ex, 'SELECT asunto, cuerpo FROM plantillas_correo WHERE clave = ? AND activa = 1', [clave]);
}

export interface CorreoFila {
  id: number;
  plantilla: string | null;
  destinatario: string;
  asunto: string;
  estado: 'pendiente' | 'enviado' | 'error';
}

export async function crear(
  ex: Ejecutor,
  d: { plantilla: string; destinatario: string; asunto: string; personaId?: number | null; usuarioDestinoId?: number | null; entidad?: string | null; entidadId?: number | null; enviadoPor?: number | null },
): Promise<number> {
  const r = await ejecutar(
    ex,
    `INSERT INTO correos_enviados (plantilla, persona_id, usuario_destino_id, destinatario, asunto, entidad, entidad_id, enviado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.plantilla, d.personaId ?? null, d.usuarioDestinoId ?? null, d.destinatario, d.asunto.slice(0, 200), d.entidad ?? null, d.entidadId ?? null, d.enviadoPor ?? null],
  );
  return Number(r.insertId);
}

export async function buscar(ex: Ejecutor, id: number): Promise<CorreoFila | null> {
  const f = await fila<CorreoFila>(ex, 'SELECT id, plantilla, destinatario, asunto, estado FROM correos_enviados WHERE id = ?', [id]);
  return f && { ...f, id: Number(f.id) };
}

export async function marcar(ex: Ejecutor, id: number, ok: boolean, error: string | null): Promise<void> {
  await ejecutar(
    ex,
    `UPDATE correos_enviados SET estado = ?, error = ?, intentos = intentos + 1, enviado_en = IF(?, UTC_TIMESTAMP(3), enviado_en) WHERE id = ?`,
    [ok ? 'enviado' : 'error', error?.slice(0, 255) ?? null, ok ? 1 : 0, id],
  );
}
