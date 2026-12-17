// Reglas puras del CRM: teléfonos comparables, SLA, asignación y resúmenes.
import { describe, expect, it } from 'vitest';
import {
  cuentaComoContacto,
  detalleTarjeta,
  embudoDe,
  estadoSla,
  nombreCorto,
  operacionDemanda,
  operacionPropiedad,
  reglaQueCoincide,
  resumenBusqueda,
  siguienteRotativo,
  tareaVencida,
  tiempoRelativo,
  type DatosAsignacion,
  type ReglaAsignacion,
} from '@/dominio/crm';
import { faltantes, PLANTILLAS } from '@/dominio/correos';
import { claveTelefono, numeroWhatsapp, telefonoLegible } from '@/dominio/telefono';

describe('teléfonos', () => {
  it('formulario, WhatsApp y carga a mano dan la misma clave (sin el 9 de los celulares)', () => {
    const clave = '+542214445566';
    expect(claveTelefono('221 15 444-5566')).toBe(clave);
    expect(claveTelefono('5492214445566')).toBe(clave);
    expect(claveTelefono('(0221) 15 444-5566')).toBe(clave);
    expect(claveTelefono('+54 9 221 444-5566')).toBe(clave);
    expect(claveTelefono('221 444-5566')).toBe(clave);
    expect(claveTelefono('+54 9 11 2345-6789')).toBe('+541123456789');
  });
  it('rechaza lo que no es un teléfono', () => {
    expect(claveTelefono('')).toBeNull();
    expect(claveTelefono(null)).toBeNull();
    expect(claveTelefono('hola')).toBeNull();
    expect(claveTelefono('123')).toBeNull();
    expect(claveTelefono('9'.repeat(50))).toBeNull();
  });
  it('números de otros países quedan en E.164', () => {
    expect(claveTelefono('+598 94 123 456')).toBe('+59894123456');
  });
  it('WhatsApp necesita el 9 en Argentina', () => {
    expect(numeroWhatsapp('+542214445566')).toBe('5492214445566');
    expect(numeroWhatsapp('+59894123456')).toBe('59894123456');
    expect(numeroWhatsapp(null)).toBeNull();
    expect(telefonoLegible('+542214445566')).toMatch(/^\+54 /);
  });
});

describe('SLA de primera respuesta', () => {
  const creadoEn = new Date('2026-12-07T12:00:00Z');
  const o = { creadoEn, primerContactoEn: null, cerradaEn: null };
  const a = (min: number) => new Date(creadoEn.getTime() + min * 60_000);
  it('a tiempo, por vencer (últimos 15 min) y vencido', () => {
    expect(estadoSla(o, 60, a(10))?.estado).toBe('a_tiempo');
    expect(estadoSla(o, 60, a(46))?.estado).toBe('por_vencer');
    expect(estadoSla(o, 60, a(60))?.estado).toBe('vencido');
    expect(estadoSla(o, 60, a(10))?.venceEn).toBe('2026-12-07T13:00:00.000Z');
  });
  it('en plazos cortos, el aviso es el último cuarto', () => {
    expect(estadoSla(o, 20, a(14))?.estado).toBe('a_tiempo');
    expect(estadoSla(o, 20, a(16))?.estado).toBe('por_vencer');
  });
  it('sin SLA si ya hubo contacto, si se cerró o si el plazo es 0', () => {
    expect(estadoSla({ ...o, primerContactoEn: a(5) }, 60, a(90))).toBeNull();
    expect(estadoSla({ ...o, cerradaEn: a(5) }, 60, a(90))).toBeNull();
    expect(estadoSla(o, 0, a(90))).toBeNull();
  });
  it('qué cuenta como contacto', () => {
    expect(cuentaComoContacto('llamada', 'saliente')).toBe(true);
    expect(cuentaComoContacto('whatsapp', 'saliente')).toBe(true);
    expect(cuentaComoContacto('whatsapp', 'entrante')).toBe(false);
    expect(cuentaComoContacto('nota', 'interna')).toBe(false);
    expect(cuentaComoContacto('reunion', 'entrante')).toBe(true);
  });
  it('tiempo relativo y tareas vencidas', () => {
    const ahora = a(0);
    expect(tiempoRelativo(a(15).toISOString(), ahora)).toBe('en 15 min');
    expect(tiempoRelativo(a(-180).toISOString(), ahora)).toBe('hace 3 h');
    expect(tiempoRelativo(a(-3 * 1440).toISOString(), ahora)).toBe('hace 3 días');
    expect(tareaVencida({ estado: 'pendiente', venceEn: a(-1).toISOString() }, ahora)).toBe(true);
    expect(tareaVencida({ estado: 'hecha', venceEn: a(-1).toISOString() }, ahora)).toBe(false);
    expect(tareaVencida({ estado: 'pendiente', venceEn: null }, ahora)).toBe(false);
  });
});

describe('asignación', () => {
  const regla = (r: Partial<ReglaAsignacion>): ReglaAsignacion => ({
    id: 1,
    orden: 1,
    embudoId: null,
    canal: null,
    operacion: null,
    tipoPropiedadId: null,
    ubicacionId: null,
    sucursalId: null,
    responsableId: 10,
    activa: true,
    ...r,
  });
  const d: DatosAsignacion = { embudoId: 1, canal: 'whatsapp', operacion: 'alquiler', tipoPropiedadId: 3, ubicaciones: [50, 5, 1], sucursalId: 1 };
  const todos = new Set([10, 20, 30]);

  it('gana la primera regla por orden cuyos criterios coinciden todos', () => {
    const reglas = [regla({ id: 1, orden: 2, responsableId: 20 }), regla({ id: 2, orden: 1, canal: 'web', responsableId: 30 }), regla({ id: 3, orden: 3, responsableId: 10 })];
    expect(reglaQueCoincide(reglas, d, todos)?.id).toBe(1);
  });
  it('la zona incluye las ubicaciones de adentro', () => {
    expect(reglaQueCoincide([regla({ ubicacionId: 5 })], d, todos)?.id).toBe(1);
    expect(reglaQueCoincide([regla({ ubicacionId: 99 })], d, todos)).toBeNull();
  });
  it('se salta reglas inactivas o con un responsable que no está disponible', () => {
    expect(reglaQueCoincide([regla({ activa: false })], d, todos)).toBeNull();
    expect(reglaQueCoincide([regla({ responsableId: 99 })], d, todos)).toBeNull();
    expect(reglaQueCoincide([regla({ operacion: 'venta' }), regla({ id: 2, orden: 2, operacion: 'alquiler', tipoPropiedadId: 3 })], d, todos)?.id).toBe(2);
  });
  it('rotativa: el siguiente después del último, dando la vuelta', () => {
    expect(siguienteRotativo([30, 10, 20], null)).toBe(10);
    expect(siguienteRotativo([30, 10, 20], 10)).toBe(20);
    expect(siguienteRotativo([30, 10, 20], 30)).toBe(10);
    expect(siguienteRotativo([10, 30], 20)).toBe(30);
    expect(siguienteRotativo([], 10)).toBeNull();
  });
});

describe('oportunidades', () => {
  it('embudo y operación', () => {
    expect(embudoDe('compra')).toBe('demanda');
    expect(embudoDe('alquilar_propiedad')).toBe('captacion');
    expect(operacionPropiedad('compra')).toBe('venta');
    expect(operacionPropiedad('alquilar_propiedad')).toBe('alquiler');
    expect(operacionDemanda('venta')).toBe('compra');
    expect(operacionDemanda('alquiler_temporario')).toBe('alquiler_temporario');
  });
  it('resumen de lo que busca y detalle de la tarjeta', () => {
    const b = {
      operacion: 'alquiler' as const,
      moneda: 'ARS' as const,
      precioMinimo: null,
      precioMaximo: '450000.00',
      ambientesMin: 2,
      dormitorios: null,
      banosMin: null,
      cocherasMin: null,
      supMin: null,
      expensasMax: null,
      amenities: [],
      tipos: [{ id: 1, nombre: 'Departamento' }],
      ubicaciones: [{ id: 5, nombre: 'Palermo' }],
      comentarios: null,
    };
    expect(resumenBusqueda(b)).toBe('Alquiler · departamento · 2+ amb. · Palermo · hasta $ 450.000');
    expect(detalleTarjeta({ operacion: 'compra', busqueda: null, propiedad: { id: 1, codigo: 'P-0001' }, titulo: null })).toBe('Compra · consulta por P-0001');
    expect(detalleTarjeta({ operacion: 'venta', busqueda: null, propiedad: null, titulo: 'Casa en Gonnet' })).toBe('Quiere vender · Casa en Gonnet');
    expect(nombreCorto({ nombre: 'Diego', apellido: 'rodríguez' })).toBe('Diego R.');
    expect(nombreCorto({ nombre: 'Diego', apellido: null })).toBe('Diego');
  });
  it('las plantillas de correo del CRM declaran sus variables', () => {
    expect(faltantes(PLANTILLAS['crm.consulta_nueva'], { nombre: 'Ana', persona: 'Lucía', canal: 'WhatsApp', detalle: 'x', mensaje: 'Sin mensaje.', vence: 'hoy', enlace: 'http://x' })).toEqual([]);
    expect(faltantes(PLANTILLAS['crm.sla_vencido'], { nombre: 'Ana' })).toEqual(['persona', 'minutos', 'accion', 'enlace']);
  });
});
