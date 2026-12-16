// Titulares (propietarios) de una propiedad: personas del CRM, con porcentaje opcional y un interlocutor principal.

export interface Titular {
  personaId: number;
  nombre: string;
  contacto: string;
  porcentaje: number | null;
  principal: boolean;
}

/** Suma de los porcentajes cargados (los vacíos no cuentan). */
export const sumaPorcentajes = (t: Pick<Titular, 'porcentaje'>[]) => Math.round(t.reduce((s, x) => s + (x.porcentaje ?? 0), 0) * 100) / 100;
