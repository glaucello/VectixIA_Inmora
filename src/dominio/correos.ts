// Plantillas de correo del sistema. El texto usa variables {{nombre}}; {{marca}} es siempre el nombre
// comercial de la marca aplicada. Más adelante la inmobiliaria podrá cambiar asunto y texto desde
// la configuración (tabla plantillas_correo); el botón y sus variables quedan fijos en el código.

export interface Plantilla {
  asunto: string;
  cuerpo: string;
  boton?: { texto: string; url: string };
  /** Variables que tiene que traer quien encola el correo (además de {{marca}}). */
  variables: readonly string[];
}

export const PLANTILLAS = {
  'portal.verificar_email': {
    asunto: 'Confirmá tu correo en {{marca}}',
    cuerpo:
      'Hola {{nombre}}:\n\nGracias por crear tu cuenta en {{marca}}. Para activarla, confirmá tu correo con el botón de abajo. El enlace vence en {{horas}} horas.\n\nSi no creaste esta cuenta, ignorá este mensaje.',
    boton: { texto: 'Confirmar mi correo', url: '{{enlace}}' },
    variables: ['nombre', 'enlace', 'horas'],
  },
  'portal.recuperar_clave': {
    asunto: 'Elegí una contraseña nueva para {{marca}}',
    cuerpo:
      'Hola {{nombre}}:\n\nRecibimos un pedido para cambiar la contraseña de tu cuenta. Elegí una nueva con el botón de abajo. El enlace vence en {{minutos}} minutos y sirve una sola vez.\n\nSi no lo pediste vos, ignorá este mensaje: tu contraseña actual sigue funcionando.',
    boton: { texto: 'Elegir contraseña nueva', url: '{{enlace}}' },
    variables: ['nombre', 'enlace', 'minutos'],
  },
  'portal.cuenta_existente': {
    asunto: 'Ya tenés una cuenta en {{marca}}',
    cuerpo:
      'Hola:\n\nAlguien intentó crear una cuenta en {{marca}} con este correo, pero ya tenés una. Si fuiste vos y no recordás la contraseña, podés elegir una nueva.\n\nSi no fuiste vos, ignorá este mensaje: no cambió nada en tu cuenta.',
    boton: { texto: 'Recuperar mi contraseña', url: '{{enlace}}' },
    variables: ['enlace'],
  },
  'crm.consulta_nueva': {
    asunto: 'Nueva consulta de {{persona}}',
    cuerpo:
      'Hola {{nombre}}:\n\nTe asignamos una consulta nueva de {{persona}} ({{canal}}): {{detalle}}.\n\n{{mensaje}}\n\nRespondé antes de {{vence}} para cumplir el plazo de primera respuesta.',
    boton: { texto: 'Abrir la ficha', url: '{{enlace}}' },
    variables: ['nombre', 'persona', 'canal', 'detalle', 'mensaje', 'vence', 'enlace'],
  },
  'crm.sla_vencido': {
    asunto: 'Sin respuesta: {{persona}} espera desde hace {{minutos}} minutos',
    cuerpo: 'Hola {{nombre}}:\n\nLa consulta de {{persona}} todavía no tuvo primer contacto y pasó el plazo de {{minutos}} minutos. {{accion}}',
    boton: { texto: 'Abrir la ficha', url: '{{enlace}}' },
    variables: ['nombre', 'persona', 'minutos', 'accion', 'enlace'],
  },
  'visitas.confirmar': {
    asunto: 'Tu visita a {{propiedad}}: {{cuando}}',
    cuerpo:
      'Hola {{nombre}}:\n\n{{agente}} te agendó una visita a {{propiedad}} ({{zona}}) el {{cuando}}. La dirección exacta te la pasamos al confirmar.\n\nConfirmá con el botón de abajo. Si no podés ir, desde el mismo enlace la podés cancelar.',
    boton: { texto: 'Confirmar o cancelar', url: '{{enlace}}' },
    variables: ['nombre', 'agente', 'propiedad', 'zona', 'cuando', 'enlace'],
  },
  'visitas.recordatorio': {
    asunto: 'Recordatorio: visita a {{propiedad}} {{cuando}}',
    cuerpo: 'Hola {{nombre}}:\n\nTe recordamos la visita a {{propiedad}} ({{zona}}) el {{cuando}} con {{agente}}.\n\nSi no podés ir, avisanos desde el enlace.',
    boton: { texto: 'Ver la visita', url: '{{enlace}}' },
    variables: ['nombre', 'agente', 'propiedad', 'zona', 'cuando', 'enlace'],
  },
  'visitas.cancelada': {
    asunto: 'Se canceló la visita a {{propiedad}}',
    cuerpo: 'Hola {{nombre}}:\n\nLa visita a {{propiedad}} del {{cuando}} quedó cancelada. {{agente}} se va a comunicar con vos para buscar otro horario.',
    variables: ['nombre', 'agente', 'propiedad', 'cuando'],
  },
  'enviadas.seleccion': {
    asunto: '{{agente}} te eligió {{cantidad}} en {{marca}}',
    cuerpo: 'Hola {{nombre}}:\n\nSegún lo que estás buscando, te elegimos {{cantidad}}.\n\n{{mensaje}}\n\nMirá las fotos y contanos cuál te interesa o si querés visitar alguna.',
    boton: { texto: 'Ver las propiedades', url: '{{enlace}}' },
    variables: ['nombre', 'agente', 'cantidad', 'mensaje', 'enlace'],
  },
  'sistema.prueba': {
    asunto: 'Correo de prueba de {{marca}}',
    cuerpo: 'Hola:\n\nEste es un correo de prueba. Si lo estás leyendo, el envío de correos de {{marca}} funciona.',
    variables: [],
  },
} as const satisfies Record<string, Plantilla>;

export type ClavePlantilla = keyof typeof PLANTILLAS;

/** Reemplaza {{variable}} por su valor. Una variable que falta queda vacía (y lo detecta quien encola). */
export const rellenar = (texto: string, v: Record<string, string>) => texto.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, k: string) => v[k] ?? '');

export const faltantes = (p: Plantilla, v: Record<string, string>) => p.variables.filter((k) => !v[k]);
