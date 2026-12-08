import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { cuentaComoContacto, NOMBRE_TIPO_INTERACCION, type Canal, type TokenApi, type OperacionOportunidad, type TipoConsulta } from '@/dominio/crm';
import { claveTelefono } from '@/dominio/telefono';
import { enTransaccion, pool } from '../db';
import * as auditoria from '../repos/auditoria';
import * as repo from '../repos/entrada';
import * as crm from '../repos/crm';
import * as personas from '../repos/personas';
import { hashTokenApi, nuevoTokenApi, tokenDeCabecera } from '../seguridad/token-api';
import { exigir } from './acceso';
import { marcarContacto, procesarConsulta } from './crm';
import { ErrorApp } from './errores';
import type { Usuario } from './sesion';

// API de entrada (tomada del CRM v3): n8n, Zernio u otra integración crean consultas (WhatsApp,
// Instagram, formularios externos, portales) y suman mensajes a la ficha 360 con un token propio.
// Authorization: Bearer inm_…; Idempotency-Key opcional para que un reintento no duplique nada.

/** Pedidos por minuto por token. */
export const LIMITE_POR_MINUTO = 60;

export interface Integracion {
  id: number;
  nombre: string;
  alcances: repo.AlcanceToken[];
}

const deSet = (s: string) => (s ? (s.split(',') as repo.AlcanceToken[]) : []);
const tokenInvalido = () => new ErrorApp(401, 'token_invalido', 'Token de API inválido, vencido o revocado.');

/** Inexistente, revocado o vencido responden lo mismo: no se revela cuál de los tres es. */
export async function autenticar(autorizacion: string | null, alcance: repo.AlcanceToken): Promise<Integracion> {
  const token = tokenDeCabecera(autorizacion);
  if (!token) throw tokenInvalido();
  const db = pool();
  const t = await repo.tokenPorHash(db, hashTokenApi(token));
  if (!t || t.revocado_en || (t.vence_en && t.vence_en.getTime() <= Date.now())) throw tokenInvalido();
  const alcances = deSet(t.alcances);
  if (!alcances.includes(alcance)) throw new ErrorApp(403, 'alcance', `Este token no tiene permiso para ${alcance}.`);
  if ((await repo.contarPedido(db, t.id)) > LIMITE_POR_MINUTO) {
    throw new ErrorApp(429, 'limite', `Superaste el límite de ${LIMITE_POR_MINUTO} pedidos por minuto. Probá de nuevo en un minuto.`);
  }
  await repo.marcarUso(db, t.id);
  return { id: t.id, nombre: t.nombre, alcances };
}

export interface Respuesta {
  estado: number;
  cuerpo: Record<string, unknown>;
}

/**
 * Corre `fn` en una transacción y, si vino Idempotency-Key, guarda la respuesta 24 horas: un
 * reintento con la misma clave recibe la misma respuesta sin repetir la operación. Si dos pedidos
 * con la misma clave llegan a la vez, el segundo choca con la clave única y devuelve la del primero.
 */
async function conIdempotencia(integ: Integracion, clave: string | null, fn: (cx: PoolConnection) => Promise<Respuesta>): Promise<Respuesta> {
  if (clave) {
    const g = await repo.respuestaGuardada(pool(), integ.id, clave);
    if (g) return { estado: g.estado, cuerpo: g.respuesta as Record<string, unknown> };
  }
  try {
    return await enTransaccion(async (cx) => {
      const res = await fn(cx);
      if (clave) await repo.guardarRespuesta(cx, integ.id, clave, res.estado, res.cuerpo);
      return res;
    });
  } catch (e) {
    if (clave && (e as { code?: string }).code === 'ER_DUP_ENTRY') {
      const g = await repo.respuestaGuardada(pool(), integ.id, clave);
      if (g) return { estado: g.estado, cuerpo: g.respuesta as Record<string, unknown> };
    }
    throw e;
  }
}

export interface ConsultaApi {
  canal: Exclude<Canal, 'salon'>;
  tipo: TipoConsulta;
  operacion: OperacionOportunidad | null;
  nombre: string;
  apellido: string | null;
  email: string | null;
  telefono: string | null;
  propiedad_codigo: string | null;
  mensaje: string | null;
  utm_fuente: string | null;
  utm_medio: string | null;
  utm_campana: string | null;
  externo_id: string | null;
  fecha: Date;
}

/** POST /api/v1/entrada/consultas */
export async function recibirConsulta(integ: Integracion, e: ConsultaApi, clave: string | null): Promise<Respuesta> {
  let propiedadId: number | null = null;
  if (e.propiedad_codigo) {
    const p = await crm.propiedadParaConsulta(pool(), { codigo: e.propiedad_codigo.trim().toUpperCase() });
    if (!p) throw new ErrorApp(422, 'propiedad_inexistente', `No hay ninguna propiedad con el código ${e.propiedad_codigo}.`);
    propiedadId = p.id;
  }
  return conIdempotencia(integ, clave, async (cx) => {
    const r = await procesarConsulta(cx, {
      persona: { nombre: e.nombre, apellido: e.apellido, email: e.email, telefono: e.telefono },
      canal: e.canal,
      tipo: e.tipo,
      operacion: e.operacion,
      propiedadId,
      mensaje: e.mensaje,
      utm: { fuente: e.utm_fuente, medio: e.utm_medio, campana: e.utm_campana },
      integracionId: integ.id,
      externoId: e.externo_id,
      fecha: e.fecha,
    });
    return {
      estado: r.oportunidadNueva ? 201 : 200,
      cuerpo: { persona_id: r.personaId, oportunidad_id: r.oportunidadId, consulta_id: r.consultaId, persona_nueva: r.personaNueva, oportunidad_nueva: r.oportunidadNueva, responsable_id: r.responsableId },
    };
  });
}

export interface InteraccionApi {
  tipo: 'whatsapp' | 'instagram' | 'correo' | 'nota' | 'llamada';
  direccion: 'entrante' | 'saliente';
  email: string | null;
  telefono: string | null;
  resumen: string;
  externo_id: string | null;
  fecha: Date;
}

/** POST /api/v1/entrada/interacciones: un mensaje que sigue a un primer contacto. */
export async function recibirInteraccion(integ: Integracion, e: InteraccionApi, clave: string | null): Promise<Respuesta> {
  return conIdempotencia(integ, clave, async (cx) => {
    const p = await personas.buscarParaUnir(cx, e.email, claveTelefono(e.telefono));
    // Sin coincidencia: la integración decide si crea una consulta. No se guarda como respuesta idempotente.
    if (!p) throw new ErrorApp(404, 'sin_coincidencia', 'No hay ninguna persona con ese correo o teléfono. Mandala como consulta nueva.');
    const ops = await crm.dePersona(cx, p.id);
    const abierta = ops.find((o) => !o.cerradaEn) ?? null;
    const id = await crm.crearInteraccion(cx, {
      personaId: p.id,
      oportunidadId: abierta?.id ?? null,
      propiedadId: null,
      tipo: e.tipo,
      direccion: e.direccion,
      resumen: e.resumen,
      externoId: e.externo_id,
      usuarioId: null,
      integracionId: integ.id,
      ocurrioEn: e.fecha,
    });
    if (id && abierta) {
      await crm.tocar(cx, abierta.id);
      // Una respuesta nuestra por WhatsApp o Instagram cumple el plazo de primera respuesta.
      if (cuentaComoContacto(e.tipo, e.direccion)) await marcarContacto(cx, abierta.id);
    }
    if (id && e.direccion === 'entrante') {
      const destino = abierta?.responsable?.id ?? p.responsableId;
      await crm.notificar(cx, [destino], {
        tipo: 'crm.mensaje',
        titulo: `${NOMBRE_TIPO_INTERACCION[e.tipo]} de ${p.apellido ? `${p.nombre} ${p.apellido}` : p.nombre}`,
        cuerpo: e.resumen.slice(0, 300),
        enlace: `/personas/${p.id}`,
      });
    }
    return { estado: id ? 201 : 200, cuerpo: { interaccion_id: id, persona_id: p.id, oportunidad_id: abierta?.id ?? null, repetida: !id } };
  });
}

// ── Pantalla de integraciones ────────────────────────────────────────────────


const iso = (d: Date | null) => (d ? d.toISOString() : null);
const aToken = (t: repo.TokenFila): TokenApi => ({
  id: t.id,
  nombre: t.nombre,
  prefijo: t.prefijo,
  alcances: deSet(t.alcances).filter((a) => (repo.ALCANCES_TOKEN as readonly string[]).includes(a)),
  venceEn: iso(t.vence_en),
  ultimoUso: iso(t.ultimo_uso),
  creadoEn: t.creado_en.toISOString(),
  creadoPor: t.creado_por_nombre,
  estado: t.revocado_en ? 'revocado' : t.vence_en && t.vence_en.getTime() <= Date.now() ? 'vencido' : 'activo',
});

export async function listarTokens(u: Usuario): Promise<TokenApi[]> {
  exigir(u, 'integraciones.gestionar');
  return (await repo.listarTokens(pool())).map(aToken);
}

/** Crea el token y lo devuelve completo UNA sola vez; en la base queda solo el hash. */
export async function crearToken(u: Usuario, d: { nombre: string; alcances: repo.AlcanceToken[]; venceEnDias: number | null }, ip: string | null): Promise<{ token: string; datos: TokenApi }> {
  exigir(u, 'integraciones.gestionar');
  const { token, prefijo, hash } = nuevoTokenApi();
  const venceEn = d.venceEnDias ? new Date(Date.now() + d.venceEnDias * 86_400_000) : null;
  const id = await enTransaccion(async (cx) => {
    const id = await repo.crearToken(cx, { nombre: d.nombre, prefijo, hash, alcances: d.alcances, venceEn, creadoPor: u.id });
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'integraciones.token_creado', entidad: 'tokens_api', entidadId: id, detalle: { nombre: d.nombre, alcances: d.alcances }, ip });
    return id;
  });
  return { token, datos: aToken((await repo.tokenPorId(pool(), id))!) };
}

export async function revocarToken(u: Usuario, id: number, ip: string | null): Promise<void> {
  exigir(u, 'integraciones.gestionar');
  await enTransaccion(async (cx) => {
    const t = await repo.tokenPorId(cx, id);
    if (!t) throw new ErrorApp(404, 'no_encontrado', 'No encontramos el token.');
    if (await repo.revocarToken(cx, id, u.id)) {
      await auditoria.registrar(cx, { usuarioId: u.id, accion: 'integraciones.token_revocado', entidad: 'tokens_api', entidadId: id, detalle: { nombre: t.nombre }, ip });
    }
  });
}

export type { TokenApi };
