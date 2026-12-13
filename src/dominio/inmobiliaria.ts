// Datos de la inmobiliaria: los que figuran en el pie del portal, en la ficha y en los documentos.
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { claveTelefono, numeroWhatsapp } from './telefono';

export const LARGOS_INMOBILIARIA = {
  razonSocial: 160,
  domicilio: 255,
  telefono: 40,
  email: 254,
  textoLegal: 1000,
  nombre: 120,
  matricula: 40,
  colegio: 120,
  jurisdiccion: 80,
} as const;

export interface DatosInmobiliaria {
  razonSocial: string | null;
  /** Con guiones: 30-12345678-9. */
  cuit: string | null;
  domicilio: string | null;
  telefono: string | null;
  /** Internacional, listo para wa.me: +5492214445566. */
  whatsapp: string | null;
  email: string | null;
  textoLegal: string | null;
}

export interface DatosMatriculado {
  nombre: string;
  matricula: string;
  colegio: string | null;
  jurisdiccion: string | null;
  principal: boolean;
  activo: boolean;
}

export interface Matriculado extends DatosMatriculado {
  id: number;
}

const PESOS_CUIT = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** "30123456781", con o sin guiones, a "30-12345678-1"; null si el dígito verificador no cierra. */
export function normalizarCuit(texto: string): string | null {
  const d = texto.replace(/[\s.-]/g, '');
  if (!/^(20|23|24|25|26|27|30|33|34)\d{9}$/.test(d)) return null;
  const resto = 11 - (PESOS_CUIT.reduce((s, peso, i) => s + peso * Number(d[i]), 0) % 11);
  // Con resto 10 no existe un CUIT válido: ARCA cambia el prefijo (23, 24, 33 o 34).
  if (resto === 10 || (resto === 11 ? 0 : resto) !== Number(d[10])) return null;
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d[10]}`;
}

/** Como lo escriba la persona ("221 15 444-5566") a "+5492214445566"; null si no es un teléfono. */
export function normalizarWhatsapp(texto: string): string | null {
  const n = numeroWhatsapp(claveTelefono(texto));
  return n ? `+${n}` : null;
}

/** "+5492214445566" a "+54 9 221 444-5566", para mostrar. */
export function whatsappLegible(numero: string): string {
  return parsePhoneNumberFromString(numero)?.formatInternational() ?? numero;
}

/** "Ana Pérez, matrícula 1234 (CUCICBA)": igual en el portal y en los documentos. */
export function firmaMatriculado(m: { nombre: string; matricula: string; colegio: string | null }): string {
  return `${m.nombre}, matrícula ${m.matricula}${m.colegio ? ` (${m.colegio})` : ''}`;
}
