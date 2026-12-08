// Teléfonos comparables (tomado del CRM v3): el formulario manda "221 15 444-5566", WhatsApp manda
// "5492214445566" y alguien carga "(0221) 15 444-5566". Los tres tienen que dar la misma clave para
// reconocer que es la misma persona (personas.telefono_e164).
import { parsePhoneNumberFromString } from 'libphonenumber-js';

/**
 * Clave de comparación en formato internacional (E.164), o null si no parece un teléfono.
 * En Argentina el "9" de los celulares aparece o no según quién escriba el número (WhatsApp lo
 * agrega; un formulario muchas veces no), así que la clave lo quita: +54 y los 10 dígitos del
 * número nacional (código de área + abonado).
 */
export function claveTelefono(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const limpio = texto.trim();
  if (!limpio || limpio.length > 40) return null;
  // Solo dígitos y largo internacional (lo que manda WhatsApp, sin "+"): se interpreta como internacional.
  const candidato = /^\d{11,15}$/.test(limpio) && !limpio.startsWith('0') ? `+${limpio}` : limpio;
  const n = parsePhoneNumberFromString(candidato, 'AR');
  if (!n || !n.isPossible()) return null;
  if (n.countryCallingCode === '54') {
    const nacional = n.nationalNumber.replace(/^9(?=\d{10}$)/, '');
    return nacional.length === 10 ? `+54${nacional}` : null;
  }
  return n.number;
}

/**
 * Número para wa.me a partir de la clave: en Argentina WhatsApp necesita el 9 de los celulares
 * (+54 9 …). Los fijos casi nunca tienen WhatsApp, así que se asume celular.
 */
export function numeroWhatsapp(clave: string | null): string | null {
  if (!clave) return null;
  const m = /^\+54(\d{10})$/.exec(clave);
  if (m) return `549${m[1]}`;
  const d = clave.replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** Para mostrar: "+54 221 444-5566" queda como lo escribió la persona; esto es solo el respaldo. */
export function telefonoLegible(clave: string): string {
  const m = /^\+54(\d{2,4})(\d{6,8})$/.exec(clave);
  return m ? `+54 ${m[1]} ${m[2]}` : clave;
}
