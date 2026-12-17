import 'server-only';
import { NOMBRE_REACCION, textoWhatsappSeleccion, type CanalEnvio, type Candidata, type ReaccionInteresado, type SeleccionPublica } from '@/dominio/agenda';
import { operacionPropiedad } from '@/dominio/crm';
import { claveTelefono, numeroWhatsapp } from '@/dominio/telefono';
import { config } from '../config';
import { enTransaccion, pool } from '../db';
import * as repo from '../repos/agenda';
import * as auditoria from '../repos/auditoria';
import * as crmRepo from '../repos/crm';
import * as matchingRepo from '../repos/matching';
import * as parametros from '../repos/parametros';
import * as personasRepo from '../repos/personas';
import * as portal from '../repos/portal-busqueda';
import { hashToken, nuevoTokenOpaco } from '../seguridad/azar';
import type { Contexto } from './auth';
import { encolarCorreo } from './correo';
import { marcarContacto } from './crm';
import { ErrorApp } from './errores';
import { deOportunidades as coincidenciasDe } from './matching';
import { conAcceso } from './oportunidades';
import type { Usuario } from './sesion';

// Propiedades enviadas (M4): el agente arma una selección de propiedades publicadas para una
// oportunidad y la manda por correo, por WhatsApp o copiando el enlace. El interesado la abre sin
// registrarse y marca qué le interesa o cuál quiere visitar; todo vuelve a la ficha 360. El enlace
// se muestra una sola vez (en la base queda su hash) y vence a los N días.

const hash = (token: string) => hashToken(token, config().JWT_REFRESH_SECRET);
const tokenValido = (t: string) => /^[A-Za-z0-9_-]{43}$/.test(t);
const enlaceInvalido = () => new ErrorApp(404, 'enlace_invalido', 'El enlace no es válido o ya venció.');

/** Sugeridas por lo que busca (o lo que coincide con el texto), para elegir qué mandar. */
export async function candidatas(u: Usuario, oportunidadId: number, q: string | null): Promise<Candidata[]> {
  const db = pool();
  const o = await conAcceso(db, u, oportunidadId, 'oportunidades.editar');
  if (o.embudo !== 'demanda') throw new ErrorApp(400, 'no_es_demanda', 'Solo se mandan propiedades a quien busca comprar o alquilar.');
  const busqueda = (await crmRepo.busquedasDe(db, [o.id])).get(o.id);
  // Con "Qué busca" cargado y sin texto: las coincidencias del matching, de mayor a menor puntaje.
  if (busqueda && !q?.trim()) {
    const c = (await coincidenciasDe([o.id])).get(o.id) ?? [];
    return c
      .filter((x) => x.estado !== 'descartada')
      .slice(0, 30)
      .map((x) => ({ id: x.propiedadId, codigo: x.codigo, titulo: x.titulo, ubicacion: x.ubicacion, precio: x.precio, yaEnviada: x.yaEnviada, puntaje: x.puntaje }));
  }
  return repo.candidatas(db, {
    oportunidadId: o.id,
    q: q?.trim() || null,
    operacion: busqueda?.operacion ?? operacionPropiedad(o.operacion),
    tipos: busqueda?.tipos.map((t) => t.id) ?? [],
    ubicaciones: busqueda?.ubicaciones.map((x) => x.id) ?? [],
    moneda: busqueda?.moneda ?? null,
    precioMaximo: busqueda?.precioMaximo ?? null,
    ambientesMin: busqueda?.ambientesMin ?? null,
  });
}

export interface ResultadoEnvio {
  enlace: string;
  /** Para abrir WhatsApp con el mensaje armado (canal whatsapp y la persona tiene teléfono). */
  whatsapp: string | null;
  correo: boolean;
  cantidad: number;
}

export async function enviar(u: Usuario, oportunidadId: number, d: { propiedades: number[]; canal: CanalEnvio; mensaje: string | null }, ip: string | null): Promise<ResultadoEnvio> {
  const raiz = config().APP_URL?.replace(/\/$/, '');
  if (!raiz) throw new ErrorApp(503, 'sin_direccion', 'Falta configurar la dirección del sitio (APP_URL) para armar el enlace.');
  return enTransaccion(async (cx) => {
    const o = await conAcceso(cx, u, oportunidadId, 'oportunidades.editar', true);
    if (o.embudo !== 'demanda') throw new ErrorApp(400, 'no_es_demanda', 'Solo se mandan propiedades a quien busca comprar o alquilar.');
    if (o.resultado !== 'abierta') throw new ErrorApp(409, 'oportunidad_cerrada', 'La oportunidad está cerrada.');
    const ids = [...new Set(d.propiedades)];
    const publicadas = await repo.publicadasDe(cx, ids);
    if (publicadas.length !== ids.length) throw new ErrorApp(400, 'no_publicada', 'Solo se pueden mandar propiedades publicadas en el portal.');
    const persona = (await personasRepo.basePorId(cx, o.personaId))!;
    if (d.canal === 'email' && !persona.email) throw new ErrorApp(400, 'sin_correo', 'La persona no tiene correo. Mandala por WhatsApp o copiando el enlace.');
    if (d.canal === 'whatsapp' && !claveTelefono(persona.telefono)) throw new ErrorApp(400, 'sin_telefono', 'La persona no tiene un teléfono válido. Mandala por correo o copiando el enlace.');

    const token = nuevoTokenOpaco();
    const dias = await parametros.leer(cx, 'enviadas.dias_enlace', 30);
    const seleccionId = await repo.crearSeleccion(cx, { oportunidadId: o.id, canal: d.canal, mensaje: d.mensaje, tokenHash: hash(token), venceEn: new Date(Date.now() + Math.max(1, dias) * 86_400_000), enviadaPor: u.id });
    for (const p of publicadas) await repo.enviar(cx, { oportunidadId: o.id, propiedadId: p.id, seleccionId, canal: d.canal, enviadaPor: u.id });
    await matchingRepo.marcarEnviadas(
      cx,
      o.id,
      publicadas.map((p) => p.id),
    );

    const enlace = `${raiz}/seleccion/${token}`;
    const cantidad = publicadas.length === 1 ? 'una propiedad' : `${publicadas.length} propiedades`;
    let correo = false;
    if (d.canal === 'email') {
      await encolarCorreo(cx, {
        plantilla: 'enviadas.seleccion',
        destinatario: persona.email!,
        variables: { nombre: persona.nombre, agente: u.nombre, cantidad, mensaje: d.mensaje || 'Si querés ver otras opciones, contanos.', enlace },
        personaId: persona.id,
        entidad: 'seleccion',
        entidadId: seleccionId,
        enviadoPor: u.id,
      });
      correo = true;
    }
    const tel = numeroWhatsapp(claveTelefono(persona.telefono));
    const whatsapp = d.canal === 'whatsapp' && tel ? `https://wa.me/${tel}?text=${encodeURIComponent(textoWhatsappSeleccion(persona.nombre, publicadas.length, enlace, d.mensaje))}` : null;

    const codigos = publicadas.map((p) => p.codigo).join(', ');
    const via = d.canal === 'email' ? 'por correo' : d.canal === 'whatsapp' ? 'por WhatsApp' : 'con un enlace';
    await crmRepo.crearInteraccion(cx, { personaId: o.personaId, oportunidadId: o.id, propiedadId: publicadas.length === 1 ? publicadas[0]!.id : null, tipo: 'propiedad_enviada', direccion: 'saliente', resumen: `Se le mandaron ${cantidad} ${via}: ${codigos}.`, usuarioId: u.id });
    // Por correo sale en el momento; por WhatsApp o enlace lo manda el agente, pero igual es un contacto.
    await marcarContacto(cx, o.id);
    await crmRepo.tocar(cx, o.id);
    await auditoria.registrar(cx, { usuarioId: u.id, accion: 'enviadas.seleccion', entidad: 'oportunidades', entidadId: o.id, despues: { seleccionId, canal: d.canal, propiedades: ids }, ip });
    return { enlace, whatsapp, correo, cantidad: publicadas.length };
  });
}

// ── Enlace del interesado (sin sesión) ───────────────────────────────────────

/** Lo que ve el interesado. La primera apertura queda registrada y avisa al responsable. */
export async function abrir(token: string): Promise<SeleccionPublica | null> {
  if (!tokenValido(token)) return null;
  return enTransaccion(async (cx) => {
    const s = await repo.seleccionPorToken(cx, hash(token), true);
    if (!s) return null;
    if (await repo.registrarVista(cx, s.id)) {
      await crmRepo.crearInteraccion(cx, { personaId: s.personaId, oportunidadId: s.oportunidadId, propiedadId: null, tipo: 'sistema', direccion: 'interna', resumen: 'Abrió la selección de propiedades que se le mandó.', usuarioId: null });
      await crmRepo.notificar(cx, [s.responsableId], { tipo: 'enviadas.vista', titulo: `${s.persona} abrió las propiedades que le mandaste`, cuerpo: null, enlace: `/personas/${s.personaId}#op-${s.oportunidadId}` });
    }
    const enviadas = await repo.propiedadesDeSeleccion(cx, s.id);
    const tarjetas = await portal.tarjetasPorId(cx, enviadas.map((e) => e.propiedadId));
    const reaccion = new Map(enviadas.map((e) => [e.propiedadId, e.reaccion]));
    return {
      nombre: s.persona,
      agente: s.agente ?? 'Tu asesor',
      mensaje: s.mensaje,
      enviadaEn: s.enviadaEn.toISOString(),
      propiedades: tarjetas.map((t) => ({ ...t, reaccion: reaccion.get(t.id) ?? 'sin_respuesta' })),
    };
  });
}

export async function reaccionar(token: string, d: { propiedadId: number; reaccion: ReaccionInteresado }, ctx: Contexto): Promise<void> {
  if (!tokenValido(token)) throw enlaceInvalido();
  await enTransaccion(async (cx) => {
    const s = await repo.seleccionPorToken(cx, hash(token), true);
    if (!s) throw enlaceInvalido();
    if (!(await portal.tarjetasPorId(cx, [d.propiedadId])).length) throw new ErrorApp(409, 'no_disponible', 'Esta propiedad ya no está disponible.');
    const antes = await repo.reaccionar(cx, s.id, d.propiedadId, d.reaccion);
    if (antes === null) throw new ErrorApp(404, 'no_encontrado', 'Esa propiedad no está en la selección.');
    if (antes === d.reaccion) return;
    const codigo = (await repo.propiedadesDeSeleccion(cx, s.id)).find((e) => e.propiedadId === d.propiedadId)!.codigo;
    const texto = d.reaccion === 'pidio_visita' ? `quiere visitar ${codigo}` : d.reaccion === 'me_interesa' ? `marcó que le interesa ${codigo}` : `marcó que no le interesa ${codigo}`;
    await crmRepo.crearInteraccion(cx, { personaId: s.personaId, oportunidadId: s.oportunidadId, propiedadId: d.propiedadId, tipo: 'propiedad_enviada', direccion: 'entrante', resumen: `${NOMBRE_REACCION[d.reaccion]}: ${codigo} (desde el enlace).`, usuarioId: null });
    await crmRepo.tocar(cx, s.oportunidadId);
    if (d.reaccion !== 'no_me_interesa') {
      await crmRepo.notificar(cx, [s.responsableId], { tipo: 'enviadas.reaccion', titulo: `${s.persona} ${texto}`, cuerpo: d.reaccion === 'pidio_visita' ? 'Agendale la visita desde su ficha.' : null, enlace: `/personas/${s.personaId}#op-${s.oportunidadId}` });
    }
    await auditoria.registrar(cx, { usuarioId: null, accion: 'enviadas.reaccion', entidad: 'oportunidades', entidadId: s.oportunidadId, despues: d, ip: ctx.ip });
  });
}
