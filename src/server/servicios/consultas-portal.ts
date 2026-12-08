import 'server-only';
import { enTransaccion, pool } from '../db';
import * as crm from '../repos/crm';
import * as maestros from '../repos/maestros';
import * as portalBusqueda from '../repos/portal-busqueda';
import type { Contexto } from './auth';
import { procesarConsulta } from './crm';
import { ErrorApp } from './errores';
import { cuentaDeSesion } from './portal';

// Formularios del portal: "Consultar" y "Pedir visita" en la ficha, y "Tasá tu propiedad". Entran al
// CRM como cualquier consulta. Contra robots: campo trampa invisible y un máximo de consultas por IP
// por hora. La respuesta es la misma pase lo que pase (no revela si la persona ya existía).

export const MAX_CONSULTAS_POR_HORA = 5;

export interface ConsultaDelPortal {
  tipo: 'consulta' | 'solicitud_visita' | 'tasacion';
  propiedadId: number | null;
  nombre: string;
  apellido: string | null;
  email: string | null;
  telefono: string | null;
  mensaje: string | null;
  operacion: 'venta' | 'alquilar_propiedad' | null;
  tipoPropiedad: string | null;
  direccion: string | null;
  ubicacionId: number | null;
  aceptaComunicaciones: boolean;
  sitioWeb?: string | null;
  origen: string | null;
}

export async function recibir(d: ConsultaDelPortal, ctx: Contexto, tokenCuenta: string | undefined): Promise<void> {
  // Robot: se responde igual que si hubiera salido bien, sin guardar nada.
  if (d.sitioWeb) return;
  const db = pool();
  if (ctx.ip && (await crm.consultasDesdeIp(db, ctx.ip, 60)) >= MAX_CONSULTAS_POR_HORA) {
    throw new ErrorApp(429, 'limite', 'Recibimos varias consultas seguidas desde tu conexión. Probá de nuevo en un rato o escribinos por WhatsApp.');
  }
  if (d.propiedadId && !(await portalBusqueda.propiedadPublicadaId(db, d.propiedadId))) {
    throw new ErrorApp(404, 'no_encontrado', 'Esa propiedad ya no está publicada.');
  }
  const cuenta = await cuentaDeSesion(tokenCuenta);
  const mensaje =
    d.tipo === 'tasacion'
      ? [`Quiere ${d.operacion === 'alquilar_propiedad' ? 'poner en alquiler' : 'vender'} su propiedad${d.tipoPropiedad ? ` (${d.tipoPropiedad.toLowerCase()})` : ''} en ${d.direccion}.`, d.mensaje]
          .filter(Boolean)
          .join('\n\n')
      : d.tipo === 'solicitud_visita'
        ? [`Pidió visitar la propiedad.`, d.mensaje].filter(Boolean).join('\n\n')
        : d.mensaje;
  await enTransaccion((cx) =>
    procesarConsulta(cx, {
      persona: { nombre: d.nombre, apellido: d.apellido, email: d.email ?? cuenta?.email ?? null, telefono: d.telefono },
      canal: 'web',
      tipo: d.tipo,
      operacion: d.tipo === 'tasacion' ? (d.operacion ?? 'venta') : null,
      propiedadId: d.tipo === 'tasacion' ? null : d.propiedadId,
      ubicacionId: d.ubicacionId,
      mensaje,
      titulo: d.tipo === 'tasacion' ? d.direccion : null,
      utm: { fuente: d.origen, medio: null, campana: null },
      cuentaId: cuenta?.id ?? null,
      ip: ctx.ip,
      agente: ctx.agente,
      consentimiento: { comunicaciones: d.aceptaComunicaciones, formulario: d.tipo },
    }),
  );
}

/** Tipos de propiedad para el formulario "Tasá tu propiedad" (solo los activos). */
export async function tiposParaTasar(): Promise<string[]> {
  return (await maestros.tipos(pool())).filter((t) => t.activo).map((t) => t.nombre);
}
