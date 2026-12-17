import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { fechaAr } from '@/dominio/agenda';
import { enArgentina } from '@/dominio/cotizaciones';
import {
  cantidadNuevas,
  criteriosAlerta,
  criteriosSinResultado,
  describirBusqueda,
  limitesRevision,
  MAX_ALERTAS,
  MAX_COMPARAR,
  MAX_FAVORITOS,
  MAX_POR_CORREO,
  MAX_SIN_RESULTADO_DIA,
  tieneCriterios,
  type Alerta,
  type Favorito,
  type Frecuencia,
} from '@/dominio/cuenta-buscador';
import { aQuery, filtrosDeQuery, type FichaPortal, type FiltrosPortal } from '@/dominio/portal-busqueda';
import { precioTexto, tituloPorDefecto } from '@/dominio/propiedades';
import { config } from '../config';
import { enTransaccion, pool } from '../db';
import * as repo from '../repos/cuenta-buscador';
import * as busqueda from '../repos/portal-busqueda';
import type { Ejecutor } from '../repos/tipos';
import type { Contexto } from './auth';
import { encolarCorreo } from './correo';
import { ErrorApp } from './errores';
import type { CuentaPortal } from './portal';
import { visitanteAnonimo } from './portal-busqueda';

// Cuenta del buscador (Fase 3, bloque 3). Favoritos y alertas son de la cuenta con sesión abierta;
// el comparador y el registro de búsquedas sin resultado son públicos y no guardan datos personales.
// Las alertas avisan solo lo que se publica después de crearlas (o de reactivarlas).

const noEncontrada = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad.');
const alertaNoEncontrada = () => new ErrorApp(404, 'no_encontrado', 'No encontramos esa alerta.');

function direccion(ruta: string): string {
  const base = config().APP_URL;
  if (!base) throw new Error('Falta APP_URL para armar los enlaces de los correos.');
  return `${base.replace(/\/$/, '')}${ruta}`;
}

// ── Favoritos ────────────────────────────────────────────────────────────────

export const idsFavoritos = (c: CuentaPortal) => repo.idsFavoritos(pool(), c.id);

/** Guarda la propiedad (y la nota, si viene). Solo publicadas; hasta MAX_FAVORITOS. */
export async function guardarFavorito(c: CuentaPortal, propiedadId: number, nota: string | null | undefined, ctx: Contexto): Promise<void> {
  await enTransaccion(async (cx) => {
    const ya = (await repo.idsFavoritos(cx, c.id)).includes(propiedadId);
    if (!ya) {
      if (!(await busqueda.propiedadPublicadaId(cx, propiedadId))) throw noEncontrada();
      if ((await repo.contarFavoritos(cx, c.id)) >= MAX_FAVORITOS) throw new ErrorApp(409, 'limite_favoritos', `Podés guardar hasta ${MAX_FAVORITOS} propiedades. Quitá alguna para sumar otra.`);
      await repo.agregarFavorito(cx, c.id, propiedadId);
      // Para las estadísticas de la propiedad: cuenta una vez por día y sin decir quién.
      await busqueda.registrarEvento(cx, { tipo: 'favorito', propiedadId, visitante: visitanteAnonimo(ctx), origen: null, esBot: false, desde: new Date(`${fechaAr(new Date())}T00:00:00-03:00`) });
    }
    if (nota !== undefined) await repo.notaFavorito(cx, c.id, propiedadId, nota?.trim() || null);
  });
}

export async function quitarFavorito(c: CuentaPortal, propiedadId: number): Promise<void> {
  await repo.quitarFavorito(pool(), c.id, propiedadId);
}

export async function misFavoritos(c: CuentaPortal): Promise<Favorito[]> {
  const db = pool();
  const r = await repo.favoritos(db, c.id);
  const tarjetas = new Map((await busqueda.tarjetasPorId(db, r.map((f) => f.propiedadId))).map((t) => [t.id, t]));
  return r.map((f) => {
    const tarjeta = tarjetas.get(f.propiedadId) ?? null;
    return {
      propiedadId: f.propiedadId,
      codigo: f.codigo,
      titulo: tarjeta?.titulo ?? f.titulo ?? tituloPorDefecto({ tipo: f.tipo, ambientes: f.ambientes, ubicacion: f.ruta }),
      nota: f.nota,
      guardadoEn: f.guardadoEn,
      tarjeta,
    };
  });
}

// ── Comparador ───────────────────────────────────────────────────────────────

/** Fichas publicadas de los códigos pedidos, en el mismo orden: las primeras MAX_COMPARAR que existan. */
export async function comparar(codigos: string[]): Promise<FichaPortal[]> {
  // Se miran a lo sumo el doble: una dirección armada a mano no dispara cientos de consultas.
  const unicos = [...new Set(codigos.map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z0-9-]{1,20}$/.test(x)))].slice(0, MAX_COMPARAR * 2);
  const db = pool();
  const fichas = await Promise.all(unicos.map((x) => busqueda.ficha(db, x)));
  return fichas.filter((f): f is FichaPortal => f !== null).slice(0, MAX_COMPARAR);
}

// ── Alertas ──────────────────────────────────────────────────────────────────

/** La búsqueda en palabras, con los nombres del tipo, la ubicación y las amenities. */
export async function describir(f: FiltrosPortal, ex: Ejecutor = pool()): Promise<string> {
  const [{ tipos, amenities }, lugar] = await Promise.all([busqueda.opcionesFiltros(ex), f.ubicacion ? busqueda.nombreUbicacion(ex, f.ubicacion) : null]);
  return describirBusqueda(f, {
    tipo: tipos.find((t) => t.slug === f.tipo)?.nombre ?? null,
    lugar,
    amenities: Object.fromEntries(amenities.map((a) => [a.clave, a.nombre])),
  });
}

/** Criterios a partir del query string de /buscar (lo que no se entiende se ignora). */
const criteriosDe = (consulta: string) => criteriosAlerta(filtrosDeQuery(new URLSearchParams(consulta.replace(/^\?/, '').slice(0, 2000))));

export async function crearAlerta(c: CuentaPortal, d: { consulta: string; nombre?: string | null; frecuencia: Frecuencia }): Promise<{ id: number }> {
  const criterios = criteriosDe(d.consulta);
  const descripcion = await describir(criterios);
  return enTransaccion(async (cx) => {
    if (await repo.alertaIgual(cx, c.id, criterios)) throw new ErrorApp(409, 'alerta_repetida', 'Ya tenés una alerta con esta misma búsqueda.');
    if ((await repo.contarAlertas(cx, c.id)) >= MAX_ALERTAS) throw new ErrorApp(409, 'limite_alertas', `Podés tener hasta ${MAX_ALERTAS} alertas. Borrá alguna para crear otra.`);
    const nombre = (d.nombre?.trim() || descripcion).slice(0, 80);
    return { id: await repo.crearAlerta(cx, { cuentaId: c.id, nombre, criterios, frecuencia: d.frecuencia }) };
  });
}

export async function misAlertas(c: CuentaPortal): Promise<Alerta[]> {
  const db = pool();
  const r = await repo.alertas(db, c.id);
  return Promise.all(
    r.map(async (a) => ({
      id: a.id,
      nombre: a.nombre,
      descripcion: await describir(a.criterios, db),
      frecuencia: a.frecuencia,
      activa: a.activa,
      enlace: `/buscar${aQuery(a.criterios)}`,
      creadaEn: a.creadaEn,
      ultimoEnvio: a.ultimoEnvio,
    })),
  );
}

export async function cambiarAlerta(c: CuentaPortal, id: number, d: { nombre?: string; frecuencia?: Frecuencia; activa?: boolean }): Promise<void> {
  const nombre = d.nombre === undefined ? undefined : d.nombre.trim().slice(0, 80);
  if (nombre === '') throw new ErrorApp(400, 'nombre_vacio', 'Poné un nombre para la alerta.');
  const ok = await enTransaccion((cx) => repo.cambiarAlerta(cx, c.id, id, { ...d, nombre }));
  if (!ok) throw alertaNoEncontrada();
}

export async function borrarAlerta(c: CuentaPortal, id: number): Promise<void> {
  if (!(await enTransaccion((cx) => repo.borrarAlerta(cx, c.id, id)))) throw alertaNoEncontrada();
}

// Enlace "dejar de recibir esta alerta" del correo: firmado, sin vencimiento y sin pedir la sesión
// (se abre desde el correo). Muestra un botón: abrir el enlace solo (o que lo abra un antivirus) no pausa nada.

const firma = (id: number) => createHmac('sha256', config().JWT_REFRESH_SECRET).update(`alerta-baja|${id}`).digest('base64url').slice(0, 32);

export const enlaceBaja = (id: number) => direccion(`/alertas/baja?a=${id}&f=${firma(id)}`);

function firmaValida(id: number, f: string): boolean {
  const esperada = Buffer.from(firma(id));
  const recibida = Buffer.from(f);
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}

/** La alerta del enlace del correo, o null si el enlace no es válido. */
export async function alertaDelEnlace(id: number, f: string): Promise<{ nombre: string; activa: boolean } | null> {
  if (!Number.isSafeInteger(id) || id <= 0 || !firmaValida(id, f)) return null;
  const a = await repo.alertaPorId(pool(), id);
  return a && { nombre: a.nombre, activa: a.activa };
}

export async function pausarPorEnlace(id: number, f: string): Promise<void> {
  if (!(await alertaDelEnlace(id, f))) throw new ErrorApp(404, 'enlace_invalido', 'El enlace no es válido o la alerta ya no existe.');
  await repo.pausarAlerta(pool(), id);
}

/**
 * Pasada del worker: busca novedades de las alertas que toca revisar (ver limitesRevision) y manda un
 * correo por alerta con lo nuevo. Devuelve cuántos correos encoló.
 */
export async function revisarAlertas(ahora = new Date(), limite = 50): Promise<number> {
  const a = enArgentina(ahora);
  const l = limitesRevision(ahora, a.fecha, a.hora);
  return enTransaccion(async (cx) => {
    let enviados = 0;
    for (const x of await repo.paraRevisar(cx, l, limite)) {
      const nuevas = await repo.novedades(cx, x.id, x.criterios);
      if (nuevas.length) {
        const tarjetas = await busqueda.tarjetasPorId(cx, nuevas.slice(0, MAX_POR_CORREO));
        const lista = tarjetas.map((t) => `${t.titulo}, ${t.ubicacion}: ${t.operaciones[0] ? precioTexto(t.operaciones[0]) : 'Consultar'}`);
        if (nuevas.length > tarjetas.length) lista.push(`Y ${nuevas.length - tarjetas.length} más.`);
        await encolarCorreo(cx, {
          plantilla: 'portal.alerta',
          destinatario: x.email,
          personaId: x.personaId,
          entidad: 'busqueda_guardada',
          entidadId: x.id,
          variables: {
            nombre: x.nombrePersona.split(/\s+/)[0] || x.nombrePersona,
            cantidad: cantidadNuevas(nuevas.length),
            alerta: x.nombre,
            lista: lista.map((s) => `• ${s}`).join('\n'),
            enlace: direccion(`/buscar${aQuery(x.criterios)}`),
            baja: enlaceBaja(x.id),
          },
        });
        await repo.registrarAvisadas(cx, x.id, nuevas);
        enviados++;
      }
      await repo.marcarRevisada(cx, x.id, nuevas.length > 0);
    }
    return enviados;
  });
}

// ── Búsquedas sin resultado ──────────────────────────────────────────────────

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|headless|lighthouse|curl|wget|python|httpclient/i;

/**
 * Registra una búsqueda del sitio que no devolvió nada (demanda sin oferta). Se vuelve a contar en el
 * servidor: si hay resultados, no se registra. Una vez por día por visitante y búsqueda, con tope diario.
 */
export async function registrarSinResultado(consulta: string, ctx: Contexto, ahora = new Date()): Promise<boolean> {
  if (!ctx.agente || BOT.test(ctx.agente)) return false;
  const criterios = criteriosSinResultado(criteriosDe(consulta));
  if (!tieneCriterios(criterios)) return false;
  const db = pool();
  if ((await busqueda.contar(db, criterios)) > 0) return false;
  const clave = createHash('sha256').update(aQuery(criterios)).digest('hex');
  const visitante = visitanteAnonimo(ctx);
  const inicioHoy = new Date(`${enArgentina(ahora).fecha}T00:00:00-03:00`);
  const ya = await repo.sinResultadoDelVisitante(db, visitante, clave, inicioHoy);
  if (ya.repetida || ya.total >= MAX_SIN_RESULTADO_DIA) return false;
  await repo.registrarSinResultado(db, { criterios, clave, descripcion: await describir(criterios, db), visitante });
  return true;
}

export const demandaSinOferta = (dias = 30, limite = 10) => repo.demandaSinOferta(pool(), dias, limite);
