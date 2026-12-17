// Genera pruebas/plan-de-prueba.html: el Plan de Prueba de VectixIA Inmora con la marca VectixIA.
// node pruebas/plan-de-prueba.ts
// Los casos viven acá abajo (CASOS). Al terminar cada bloque se agregan sus casos y se actualiza el estado.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');

const VERSION = '0.19';
const FECHA = '14 de diciembre de 2026';

type Cobertura = 'auto' | 'manual' | 'ambas';
type Estado = 'ok' | 'pendiente' | 'falla' | 'futuro';
type Prioridad = 'Alta' | 'Media' | 'Baja';

interface Caso {
  id: string;
  titulo: string;
  rol: string;
  pasos: string[];
  esperado: string;
  prioridad: Prioridad;
  cobertura: Cobertura;
  estado: Estado;
  nota?: string;
}

interface Modulo {
  clave: string;
  nombre: string;
  bloque: string;
  resumen: string;
  archivos?: string;
  casos: Caso[];
}

const c = (id: string, titulo: string, rol: string, pasos: string[], esperado: string, prioridad: Prioridad, cobertura: Cobertura, estado: Estado, nota?: string): Caso =>
  ({ id, titulo, rol, pasos, esperado, prioridad, cobertura, estado, nota });

const MODULOS: Modulo[] = [
  {
    clave: 'ACC', nombre: 'Ingreso y seguridad', bloque: 'Fase 1',
    resumen: 'Inicio de sesión con verificación en dos pasos, bloqueo por intentos, sesiones con renovación rotativa, CSRF y matriz de permisos de todas las rutas.',
    archivos: 'tests/integracion/auth.test.ts · seguridad.test.ts · tests/unit/totp.test.ts, seguridad.test.ts, permisos.test.ts',
    casos: [
      c('ACC-01', 'Primer ingreso con alta del segundo factor', 'Admin', ['Entrar a /login con correo y clave.', 'Escanear el QR con una app de autenticación y cargar el código.', 'Guardar los códigos de recuperación.'], 'Queda la sesión abierta en /panel. Los códigos de recuperación se muestran una sola vez.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026.'),
      c('ACC-02', 'Error de ingreso no revela si el correo existe', 'Visitante', ['Probar un correo inexistente.', 'Probar un correo válido con clave mala.'], 'El mensaje es idéntico en los dos casos.', 'Alta', 'auto', 'ok'),
      c('ACC-03', 'Bloqueo tras 5 intentos fallidos', 'Cualquiera', ['Fallar la clave 5 veces.', 'Cargar la clave correcta.'], 'La cuenta queda bloqueada aunque la clave final sea correcta.', 'Alta', 'auto', 'ok'),
      c('ACC-04', 'Código de verificación de un solo uso', 'Cualquiera', ['Ingresar con un código válido.', 'Cerrar sesión y repetir el mismo código.'], 'El código repetido se rechaza; uno nuevo se acepta. Un código de recuperación sirve una vez.', 'Alta', 'auto', 'ok'),
      c('ACC-05', 'Renovación de sesión y robo de refresh', 'Cualquiera', ['Renovar la sesión.', 'Reusar el refresh anterior.'], 'Reusar un refresh ya rotado revoca toda la sesión. Dos pestañas a la vez no se cortan entre sí.', 'Alta', 'auto', 'ok'),
      c('ACC-06', 'Cerrar sesión corta el acceso al instante', 'Cualquiera', ['Cerrar sesión.', 'Repetir un pedido a la API con la cookie anterior.'], '401.', 'Alta', 'auto', 'ok'),
      c('ACC-07', 'Pedidos de otro origen (CSRF)', 'Cualquiera', ['Enviar una mutación con Origin ajeno o sin Origin.'], 'Se rechaza aunque la cookie sea válida.', 'Alta', 'auto', 'ok'),
      c('ACC-09', 'Olvidé mi contraseña (equipo)', 'Cualquier usuario', ['Ingreso › Olvidé mi contraseña.', 'Pedir el enlace con un correo del equipo y con uno que no lo es.', 'Abrir el enlace del correo y elegir una contraseña nueva.', 'Volver a abrir el mismo enlace.', 'Ingresar con la contraseña nueva.'], 'La pantalla responde lo mismo exista o no el correo. El enlace sirve una vez, vence a los 60 minutos y uno nuevo anula el anterior. Se cierran las sesiones abiertas, llega el aviso de cambio y el ingreso sigue pidiendo el segundo factor. Desde la recuperación del portal, un correo del equipo recibe el enlace del panel. En el ingreso del portal (botón Ingresar del sitio), el correo y la contraseña correctos de alguien del equipo pasan directo al código del panel (o a configurarlo), sin volver a escribirlos y con el cursor en el código; con la contraseña mal, el mismo mensaje que cualquier correo, y cuenta como intento fallido del equipo.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026 en la copia de pruebas (sin correos reales) y por el usuario con su cuenta.'),
      c('ACC-08', 'Matriz de permisos de todas las rutas', 'Todos los roles', ['La prueba descubre cada ruta de /api/v1 y la llama sin sesión, con token falso y con cada rol.'], 'Ninguna ruta privada responde sin sesión; cada una exige su permiso.', 'Alta', 'auto', 'ok'),
      c('ACC-09', 'Los cambios de rol rigen en el próximo pedido', 'Admin', ['Quitarle un permiso a un rol con una sesión abierta.', 'Repetir la acción con esa persona.'], '403 sin volver a iniciar sesión.', 'Media', 'auto', 'ok'),
    ],
  },
  {
    clave: 'USR', nombre: 'Usuarios y roles', bloque: 'Fase 1',
    resumen: 'Invitación con contraseña temporal, roles del sistema y propios, desactivación y restablecimiento de acceso.',
    archivos: 'tests/integracion/usuarios.test.ts · tests/unit/usuarios.test.ts',
    casos: [
      c('USR-01', 'Invitar a una persona con dos roles', 'Admin', ['Usuarios › Invitar.', 'Elegir Agente y Tasador.', 'Ingresar con la contraseña temporal.'], 'Obliga a elegir una contraseña propia y suma los permisos de los dos roles.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026.'),
      c('USR-02', 'Nadie se quita el rol de admin', 'Admin', ['Editar el propio usuario y quitar Administrador.'], 'Se rechaza. Tampoco se puede desactivar al último admin.', 'Alta', 'auto', 'ok'),
      c('USR-03', 'Desactivar corta las sesiones', 'Admin', ['Desactivar a un agente con sesión abierta.', 'El agente navega.'], 'El agente pierde el acceso en el siguiente pedido.', 'Alta', 'auto', 'ok'),
      c('USR-04', 'Rol propio con alcance', 'Admin', ['Crear un rol con permisos de inventario y alcance "sucursal".', 'Asignarlo y probar.'], 'Ve solo lo de su sucursal. Un rol en uso no se borra.', 'Media', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026.'),
      c('USR-05', 'El agente no ve usuarios ni roles', 'Agente', ['Abrir /usuarios.'], 'No aparece en el menú; la API responde 403.', 'Media', 'auto', 'ok'),
    ],
  },
  {
    clave: 'MAR', nombre: 'Identidad de marca', bloque: 'Fase 1',
    resumen: 'Varios manuales de marca, uno aplicado; colores con control de contraste, fuentes del catálogo y logos propios. La marca aplicada viste todo el sistema.',
    archivos: 'tests/integracion/marca.test.ts · tests/unit/tokens-marca.test.ts, tema.test.ts',
    casos: [
      c('MAR-01', 'Contraste malo no se publica', 'Admin', ['Cargar un primario claro (p. ej. #F5D000).', 'Guardar y publicar.'], 'Se guarda el borrador pero publicar se bloquea con el motivo.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026; la API también lo rechaza.'),
      c('MAR-02', 'Aplicar otro manual cambia todo el sistema', 'Admin', ['Publicar y aplicar un segundo manual.', 'Recorrer backoffice y portal.'], 'Colores, fuentes, bordes y logo cambian en todas las pantallas; solo hay uno aplicado.', 'Alta', 'manual', 'ok', 'Verificado el 14/12/2026 en inicio, búsqueda, ficha, propiedades y demanda.'),
      c('MAR-03', 'Logos: tipo y proporción', 'Admin', ['Subir un PDF como logo.', 'Subir un isotipo muy alargado.'], 'Los dos se rechazan con el motivo.', 'Media', 'auto', 'ok'),
      c('MAR-04', 'El agente no ve la marca', 'Agente', ['Abrir /marca.'], '403 y sin entrada en el menú.', 'Baja', 'auto', 'ok'),
    ],
  },
  {
    clave: 'OPS', nombre: 'Cola de trabajos, correos y respaldos', bloque: 'Fase 1',
    resumen: 'Worker con reintentos, correos con la marca (en la PC quedan como .eml) y respaldos cifrados verificables.',
    archivos: 'tests/integracion/portal.test.ts (cola) · respaldo.test.ts · correo-saliente.test.ts · tests/unit/correos.test.ts, respaldo.test.ts',
    casos: [
      c('OPS-01', 'Correo local sin SMTP', 'Sistema', ['Generar un correo (p. ej. consulta nueva).', 'Correr pnpm worker.'], 'Aparece el .eml en uploads/correos-locales con la marca aplicada.', 'Media', 'ambas', 'ok', 'Verificado el 14/12/2026.'),
      c('OPS-02', 'Reintentos con espera creciente', 'Sistema', ['Forzar un error transitorio en un trabajo.'], 'Se reintenta con espera creciente; un error definitivo falla de una.', 'Media', 'auto', 'ok'),
      c('OPS-03', 'Respaldo y restauración', 'Técnico', ['pnpm respaldar.', 'pnpm restaurar <archivo> --base inmora_restaurada.'], 'La base y los archivos quedan idénticos; sin la clave no se abre.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026: 132 tablas y los archivos, idénticos. Los correos locales no entran en el respaldo.'),
      c('OPS-04', 'Correo saliente (SMTP)', 'Administrador', ['Integraciones › Correo saliente: cargar servidor, puerto, usuario, contraseña y remitente.', 'Guardar sin remitente.', 'Guardar completo y tocar "Probar conexión".', 'Volver a guardar sin escribir la contraseña.'], 'Sin remitente avisa en el campo. La contraseña se guarda cifrada, nunca vuelve al navegador y se conserva si se deja vacía. Probar conexión informa el resultado en palabras claras; un agente no ve la sección.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026 en la copia con un servidor ficticio (escritorio y 375 px). En inmora_dev quedó la cuenta de Hostinger del CRM VectixIA; la conexión real con Hostinger dio "Conexión y autenticación correctas".'),
      c('OPS-05', 'Correo de prueba', 'Administrador', ['Integraciones › Correo saliente › Mandar correo de prueba.', 'Elegir la dirección y mandar.'], 'Llega un correo con la marca aplicada; si falla, se muestra el motivo y el estado pasa a "Con error".', 'Media', 'ambas', 'ok', 'Verificado el 14/12/2026: el correo real llegó a Gmail por Hostinger con la marca aplicada; el error, con un servidor ficticio.'),
    ],
  },
  {
    clave: 'MAE', nombre: 'Maestros, ubicaciones y dólar MEP', bloque: 'Fase 2 · bloque 1',
    resumen: 'Tipos de propiedad, características y motivos; ubicaciones oficiales de Georef; cotización del dólar MEP con tres fuentes.',
    archivos: 'tests/integracion/maestros.test.ts · tests/unit/maestros.test.ts',
    casos: [
      c('MAE-01', 'Nombre repetido sin importar acentos', 'Admin', ['Crear el tipo "Duplex" si existe "Dúplex".'], '409 con el mensaje; todo cambio queda auditado.', 'Media', 'auto', 'ok'),
      c('MAE-02', 'Agregar barrio y renombrar', 'Admin', ['Agregar un sub-barrio.', 'Renombrar el barrio padre.'], 'Se rehace la ruta de toda la rama.', 'Media', 'auto', 'ok'),
      c('MAE-03', 'Dólar MEP con fuentes caídas', 'Sistema', ['Simular la caída de DolarAPI, ArgentinaDatos y CriptoYa.'], 'Rige la última cotización y se avisa a quien edita maestros.', 'Media', 'auto', 'ok'),
      c('MAE-04', 'Corrección manual del día', 'Admin', ['Maestros y dólar › Dólar MEP › corregir.'], 'La manual manda sobre la automática del mismo día y se puede quitar.', 'Baja', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026.'),
      c('MAE-05', 'Datos de la inmobiliaria', 'Admin', ['Inmobiliaria › cargar contacto, razón social y CUIT.', 'Poner un CUIT con el último número cambiado.', 'Abrir una ficha del portal.'], 'El CUIT malo se rechaza en su campo. Lo guardado aparece al instante en los botones de contacto de la ficha, el pie del portal y el PDF. Gerencia ve los datos pero no los cambia.', 'Alta', 'ambas', 'ok'),
      c('MAE-06', 'Corredor principal y matrícula', 'Admin', ['Agregar dos corredores.', 'Desactivar al principal.', 'Marcar al otro como principal.'], 'Mientras haya activos, uno solo es el principal. El principal figura con su matrícula en el pie del portal, la ficha en PDF y el informe de tasación.', 'Alta', 'ambas', 'ok'),
    ],
  },
  {
    clave: 'INV', nombre: 'Inventario de propiedades', bloque: 'Fase 2 · bloque 2',
    resumen: 'Listado con filtros según el alcance del rol, alta, ficha editable, venta y alquiler a la vez, ciclo de estados e historial de precios.',
    archivos: 'tests/integracion/propiedades.test.ts · tests/unit/propiedades.test.ts',
    casos: [
      c('INV-01', 'Alta de una propiedad', 'Agente', ['Propiedades › Nueva.', 'Completar tipo, ubicación, operación y precio.'], 'Queda en borrador con código P-0001, a nombre del agente y con historial.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026.'),
      c('INV-02', 'Cada agente ve solo las suyas', 'Agente', ['Ingresar con dos agentes distintos.'], 'Cada uno ve sus propiedades; administración ve todas sin editar.', 'Alta', 'auto', 'ok'),
      c('INV-03', 'Publicar y dar de baja', 'Admin / Agente', ['Intentar publicar como agente.', 'Publicar como admin.', 'Dar de baja sin motivo.'], 'El agente no puede publicar; la baja exige motivo; todo queda en el historial.', 'Alta', 'auto', 'ok'),
      c('INV-04', 'Cambio de precio con historial', 'Gerencia', ['Cambiar el precio de venta.'], 'Exige permiso; el historial muestra valor anterior, nuevo y quién.', 'Media', 'auto', 'ok'),
      c('INV-05', 'Ubicación pública aproximada', 'Agente', ['Propiedad › Punto en el mapa › Marcar el punto: mover el mapa o pegar las coordenadas de Google Maps.', 'Ver la propiedad en el portal.'], 'El portal muestra un área aproximada, nunca la dirección.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026 en escritorio y a 375 px: pegando coordenadas y marcando en el mapa de MapTiler.'),
      c('INV-06', 'Duplicar una propiedad', 'Agente / Admin', ['Ficha › Duplicar › Duplicar.'], 'Se crea otra propiedad en borrador con código nuevo, los mismos datos, precio, punto del mapa y titulares, sin fotos, llaves ni autorizaciones. El agente queda como captador de la copia y no puede duplicar lo ajeno.', 'Media', 'ambas', 'ok', 'Verificado el 16/12/2026 en la copia de pruebas.'),
      c('INV-07', 'Titulares de la propiedad', 'Agente', ['Ficha › Titulares › + Titular: buscar en el CRM o cargar una persona nueva, con porcentaje.', 'Sumar un segundo titular y elegirlo como principal.', 'Quitar al principal.'], 'El primero queda principal y siempre hay uno; los porcentajes no pasan de 100 y la persona no se repite. No se pueden sumar personas que el usuario no ve.', 'Alta', 'ambas', 'ok', 'Verificado el 16/12/2026 en la copia de pruebas.'),
      c('INV-08', 'Autorizaciones con vencimiento', 'Agente', ['Ficha › Autorizaciones › + Autorización: operación, exclusiva, fechas y honorarios.', 'Subir el PDF firmado y abrirlo.', 'Renovar, corregir y revocar.'], 'No se cargan dos vigentes superpuestas para la misma operación. Renovar crea la siguiente desde el día posterior. El PDF solo acepta PDF y lo ve quien tiene documentación privada (administración no).', 'Alta', 'ambas', 'ok', 'Verificado el 16/12/2026 en la copia de pruebas.'),
      c('INV-09', 'Aviso de autorización por vencer', 'Sistema', ['Dejar el worker andando con una autorización que vence en menos de 30 días.'], 'Avisa en la campana al captador y al responsable una vez por tramo (30, 15 y 5 días) y crea la tarea "Renovar la autorización" en el primer aviso. Al pasar la fecha la marca vencida y avisa.', 'Alta', 'ambas', 'ok', 'Verificado el 16/12/2026 en la copia de pruebas.'),
      c('INV-10', 'Acciones masivas en el listado', 'Admin / Agente', ['Propiedades › elegir varias con las casillas.', 'Cambiar estado o asignar responsable.'], 'Cada propiedad se procesa con sus reglas y permisos: las que no pueden cambiar se informan con el motivo y quedan elegidas; las demás se cambian. Hasta 50 por vez.', 'Media', 'ambas', 'ok', 'Verificado el 16/12/2026 en la copia de pruebas.'),
    ],
  },
  {
    clave: 'MAT', nombre: 'Matching de búsquedas y propiedades', bloque: 'Fase 3 · bloque 2',
    resumen: 'Cruza "Qué busca" de cada oportunidad de demanda con la cartera publicada, con un puntaje de 0 a 100 explicado criterio por criterio. Solo avisa al agente; al interesado se le manda desde "Enviar propiedades".',
    archivos: 'tests/integracion/matching.test.ts · tests/unit/matching.test.ts',
    casos: [
      c('MAT-01', 'Coincidencias al guardar "Qué busca"', 'Agente', ['Ficha de la persona › Cargar qué busca: operación, precio, ambientes, tipo, zonas e imprescindibles.', 'Guardar.'], 'En la oportunidad aparece "Coincidencias (N)" de mayor a menor puntaje, cada una con su porcentaje y el detalle: qué cumple, qué cumple a medias y qué le falta. Quien guarda no recibe avisos.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('MAT-02', 'Qué excluye y qué solo resta', 'Sistema', ['Buscar departamento en una zona hasta USD 100.000.'], 'No entran otra operación, otro tipo, zonas lejanas ni precios más de 10 % arriba del máximo. Una zona vecina (mismo partido o centro a 4 km o menos), un dato faltante o un imprescindible ausente restan puntos. Otras monedas se comparan al MEP del día. Hace falta 60 % para entrar.', 'Alta', 'auto', 'ok'),
      c('MAT-03', 'Aviso al publicar', 'Sistema', ['Publicar una propiedad que coincide con búsquedas de dos agentes.'], 'Cada responsable recibe un solo aviso en la campana, que junta todas sus búsquedas y lleva a la oportunidad. Recalcular no repite el aviso.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('MAT-04', 'Aviso por baja de precio', 'Gerencia', ['Bajar el precio de una propiedad publicada.'], 'Vuelve a avisar "bajó de precio y coincide…", salvo en las oportunidades donde la descartaron.', 'Media', 'auto', 'ok'),
      c('MAT-05', 'Descartar y volver a mostrar', 'Agente', ['Coincidencias › Descartar.', 'Descartadas › Volver a mostrar.'], 'La descartada sale de la lista y de las sugeridas para enviar; vuelve con "Volver a mostrar". Otro agente sin acceso a la oportunidad recibe 404. Queda auditado.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('MAT-06', 'Interesados en la ficha de la propiedad', 'Agente / Admin', ['Abrir una propiedad publicada.'], '"Interesados que coinciden" lista las oportunidades que quien mira puede ver, con puntaje, responsable, si ya se la mandaron y por qué coincide; las descartadas se cuentan aparte.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('MAT-07', 'Enviar propiedades sugiere por coincidencia', 'Agente', ['Oportunidad › Enviar propiedades.', 'Mandar una.'], 'Sugiere las coincidencias con su porcentaje; al mandarla queda como enviada. Si deja de estar publicada ya no se sugiere.', 'Media', 'auto', 'ok'),
      c('MAT-08', 'Búsquedas anteriores al matching', 'Sistema', ['Dejar el worker andando.'], 'Cruza de a 20 las búsquedas que nunca se calcularon, sin mandar avisos de golpe.', 'Baja', 'auto', 'ok'),
    ],
  },
  {
    clave: 'CTA', nombre: 'Cuenta del buscador', bloque: 'Fase 3 · bloque 3',
    resumen: 'El visitante con cuenta guarda propiedades con notas, compara hasta 4, crea alertas por correo y las maneja desde Mi cuenta. Las búsquedas sin resultado se registran para la gerencia.',
    archivos: 'tests/integracion/cuenta-buscador.test.ts · tests/unit/cuenta-buscador.test.ts · tests/integracion/proxy.test.ts',
    casos: [
      c('CTA-01', 'Guardar con el corazón', 'Visitante', ['Resultados, inicio o ficha › tocar el corazón.'], 'Con cuenta queda guardada al instante y el corazón se rellena en todas las tarjetas. Sin cuenta lleva a Ingresar y vuelve a la misma página. Solo se guardan propiedades publicadas.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('CTA-02', 'Mis guardadas con nota', 'Visitante', ['Mi cuenta › Propiedades guardadas.', 'Escribir una nota › Guardar nota.', 'Quitar.'], 'La nota la ve solo esa cuenta y queda guardada. Quitar la saca de la lista. Otra cuenta no ve las guardadas de esta.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('CTA-03', 'Comparar lado a lado', 'Visitante', ['Marcar de 2 a 4 guardadas › Comparar.'], 'Tabla con precio, precio por m² (marca el más bajo si están en la misma moneda), expensas, ubicación, superficies, ambientes y comodidades. Hasta 4, solo publicadas. En el celular se desliza de costado con los rótulos fijos.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('CTA-04', 'Crear alerta desde la búsqueda', 'Visitante', ['Buscar › Crear alerta.', 'Elegir nombre y frecuencia.'], 'Queda en Mi cuenta. La misma búsqueda dos veces avisa que ya existe; hasta 10 alertas por cuenta. Solo avisa lo publicado desde ese momento.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('CTA-05', 'Correo de la alerta', 'Sistema', ['Publicar una propiedad que cumple la alerta.', 'Dejar el worker andando.'], 'Llega un correo con la marca: cuántas hay, hasta 10 con precio, botón a la búsqueda y enlace para dejar de recibirla. No repite lo ya avisado. "Apenas se publique" sale en la pasada siguiente; diaria y semanal, desde las 9 de Argentina.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas, sin enviar: el correo quedó armado en la cola y se canceló.'),
      c('CTA-06', 'Pausar desde el correo', 'Visitante', ['Correo de alerta › enlace "Para dejar de recibirla".', 'Dejar de recibirla.'], 'La alerta queda pausada sin pedir ingreso. Un enlace alterado no sirve. Se reactiva desde Mi cuenta y no manda lo publicado mientras estuvo pausada.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('CTA-07', 'Cambiar, pausar y borrar alertas', 'Visitante', ['Mi cuenta › Alertas › cambiar frecuencia, Pausar, Reactivar, Borrar.'], 'Cada cambio queda guardado. Otra cuenta recibe 404. Borrar elimina la alerta y lo que se le había avisado.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('CTA-08', 'Lo que buscan y no encuentran', 'Gerencia', ['Buscar algo sin resultados en el sitio.', 'Panel.'], '"Lo que buscan en el sitio y no encuentran" lista esas búsquedas de los últimos 30 días, agrupadas, con cuántas veces y un enlace. Cada visitante cuenta una vez por día; no cuentan robots, búsquedas sin filtros ni las que sí tienen resultados. Lo ve quien tiene permiso de reportes.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
    ],
  },
  {
    clave: 'EST', nombre: 'Estadísticas diarias', bloque: 'Fase 3 · bloque 4',
    resumen: 'Cuántos miran y consultan cada propiedad en el sitio, día por día, para el equipo y más adelante para el propietario. Sin datos de quién la miró.',
    archivos: 'tests/integracion/estadisticas.test.ts · tests/unit/estadisticas.test.ts',
    casos: [
      c('EST-01', 'Consolidación diaria', 'Sistema', ['Dejar el worker andando.'], 'Al arrancar rehace los últimos 90 días y después hoy y ayer cada 10 minutos, por día de Argentina. Junta vistas, personas distintas, clics en WhatsApp, PDF, veces que la guardaron, consultas y pedidos de visita de cualquier canal, y visitas realizadas. Repetir no suma dos veces.', 'Alta', 'auto', 'ok'),
      c('EST-02', 'Qué no cuenta', 'Sistema', ['Mirar la ficha varias veces en el día, como robot y con la sesión del equipo abierta.'], 'Cada persona cuenta una vez por día. Los robots y quien tiene la sesión del equipo abierta no suman vistas, clics ni descargas.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('EST-03', 'En el sitio, en la ficha de la propiedad', 'Agente / Admin', ['Panel › Propiedades › abrir una publicada.'], '"En el sitio, últimos 30 días" muestra las cifras con la variación contra los 30 días anteriores, las consultas cada 100 vistas, un gráfico de vistas por día (con el detalle al pasar el mouse o con el teclado) y la tabla día por día. Quien no tiene acceso a la propiedad no la ve.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('EST-04', 'Las más vistas, en el Panel', 'Gerencia', ['Panel.'], '"Las más vistas en el sitio" lista las de más vistas de los últimos 30 días con consultas y consultas cada 100 vistas, al lado de "Lo que buscan y no encuentran". Lo ve quien tiene permiso de reportes.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('EST-05', 'Eventos viejos', 'Sistema', ['Dejar el worker andando.'], 'Los eventos crudos de más de 400 días se borran; lo consolidado por día queda.', 'Baja', 'auto', 'ok'),
    ],
  },
  {
    clave: 'TER', nombre: 'Termómetro de la cartera', bloque: 'Fase 3 · bloque 6',
    resumen: 'Cómo viene cada propiedad publicada (la miran y no consultan, sin movimiento, con movimiento o recién publicada) y su precio por m² frente a las parecidas de la cartera, con qué hacer en cada caso.',
    archivos: 'tests/integracion/termometro.test.ts · tests/unit/termometro.test.ts',
    casos: [
      c('TER-01', 'Diagnóstico diario', 'Sistema', ['Dejar el worker andando con publicadas de distinto movimiento.'], 'Después de consolidar las estadísticas, cada publicada queda en un estado según los parámetros termometro.dias_sin_actividad (30) y termometro.vistas_por_consulta (80). Las que dejan de estar publicadas salen del termómetro.', 'Alta', 'auto', 'ok'),
      c('TER-02', 'Aviso al responsable', 'Agente', ['Que una propiedad suya entre en "La miran y no consultan" o "Sin movimiento".'], 'Le llega un aviso en la campana con el motivo y el enlace a la ficha. No se repite el mismo aviso antes de 14 días.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('TER-03', 'Termómetro en la ficha', 'Agente', ['Abrir una publicada con muchas vistas y una consulta, y con al menos 3 parecidas.'], 'Muestra el estado, el porqué con números, qué hacer, y el precio por m² contra la mediana de las parecidas, con la banda de la mitad de ellas y el precio que la dejaría en la mediana. Sin superficie o sin parecidas suficientes, lo dice.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('TER-04', 'No insistir con el precio', 'Agente', ['Bajar el precio y volver a mirar el termómetro.'], 'Durante 14 días sugiere esperar en vez de otro cambio de precio.', 'Media', 'auto', 'ok'),
      c('TER-05', 'Para revisar, en el Panel', 'Agente / Gerencia', ['Panel.'], '"Propiedades para revisar" lista las publicadas en alerta, las más viejas en ese estado primero. Cada agente ve las suyas; gerencia y administración, todas con su responsable.', 'Media', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('TER-06', 'En el celular', 'Agente', ['Ficha a 375 px.'], 'La tarjeta se lee sin desplazamiento lateral.', 'Baja', 'manual', 'ok', 'Verificado el 17/12/2026 a 375 px en el navegador; falta un teléfono real.'),
    ],
  },
  {
    clave: 'PROP', nombre: 'Portal de propietarios', bloque: 'Fase 3 · bloque 5',
    resumen: 'El dueño sigue su propiedad desde su cuenta del sitio (estado, rendimiento, visitas con la devolución que el agente decide mostrar y documentos privados) y puede cargar una propiedad nueva para que el equipo la revise.',
    archivos: 'tests/integracion/propietarios.test.ts · tests/unit/propietarios.test.ts',
    casos: [
      c('PROP-01', 'Dar acceso al titular', 'Agente', ['Ficha de una propiedad › Titulares › "Dar acceso al sitio" en un titular con correo.', 'Repetir enseguida.'], 'Le llega un correo para elegir su contraseña (enlace de 7 días) y el titular pasa a "Invitado al sitio". Si ya tenía cuenta verificada recibe un aviso en vez de la invitación. Repetir dentro del minuto no manda otro correo. Sin correo, o con un correo de otra cuenta, se informa el motivo.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('PROP-02', 'Primer ingreso del dueño', 'Propietario', ['Abrir el enlace del correo.', 'Elegir contraseña.'], 'Entra a Mi cuenta con el aviso de bienvenida y ve "Tus propiedades". En la ficha del equipo el titular pasa a "Sigue la propiedad en el sitio".', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('PROP-03', 'Tablero de la propiedad', 'Propietario', ['Mi cuenta › tocar su propiedad.'], 'Ve estado explicado, precio, su agente, el rendimiento de los últimos 30 días y las visitas de 6 meses. De cada visita ve fecha, estado y solo la devolución marcada para mostrar; nunca quién visitó ni notas internas. No puede abrir propiedades de otro (404).', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('PROP-04', 'Devolución visible o no', 'Agente', ['Cerrar una visita con devolución, una vez con "Mostrársela al propietario" y otra sin.'], 'El dueño solo ve la marcada.', 'Media', 'auto', 'ok'),
      c('PROP-05', 'Sus vistas no cuentan', 'Propietario', ['Con su sesión, mirar la ficha pública de su propiedad.'], 'No suma vistas ni clics en las estadísticas.', 'Media', 'auto', 'ok'),
      c('PROP-06', 'Documentos privados', 'Propietario / Agente', ['Subir un PDF con acentos en el nombre desde Mi cuenta.', 'Verlo desde la ficha del equipo.', 'Subir un archivo que no es PDF ni imagen.'], 'Se guarda fuera de lo público, se descarga con su nombre original y lo ven el dueño y el equipo con permiso de documentos. Un archivo de otro tipo, o más de 15 MB, se rechaza.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('PROP-07', 'Publicá tu propiedad', 'Propietario', ['Sin sesión, ir a /publicar.', 'Ingresar y completar los 5 pasos, con errores a propósito.'], 'Sin sesión pide ingresar. Cada paso marca sus errores junto al campo. Al enviar queda "En revisión" en Mi cuenta, con el dueño como titular y en el embudo de captación como alta del propietario. Si la dirección ya existe, la consulta lo avisa. Más de 3 pendientes por cuenta se rechaza.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('PROP-08', 'Revisión y publicación', 'Agente', ['Abrir la propiedad cargada por el dueño.', 'Publicarla.'], 'La ficha avisa que la cargó el propietario. Al publicarla por primera vez se le manda un correo al dueño con cuenta.', 'Alta', 'ambas', 'ok', 'Verificado el 17/12/2026 en la copia de pruebas.'),
      c('PROP-09', 'En el celular', 'Propietario', ['Mi cuenta, tablero y asistente a 375 px.'], 'Se lee sin desplazamiento lateral; los pasos muestran solo el nombre del actual.', 'Media', 'manual', 'ok', 'Verificado el 17/12/2026 a 375 px en el navegador; falta un teléfono real.'),
    ],
  },
  {
    clave: 'IMP', nombre: 'Importación de cartera', bloque: 'Fase 2 · bloque 3',
    resumen: 'Excel (.xlsx) o CSV con la plantilla propia; revisión fila por fila y confirmación en un segundo paso.',
    archivos: 'tests/integracion/importaciones.test.ts · tests/unit/importacion.test.ts',
    casos: [
      c('IMP-01', 'Importar una cartera real', 'Admin', ['Descargar la plantilla.', 'Completar 20 filas con errores a propósito.', 'Subir y revisar.'], 'Cada fila muestra sus errores y advertencias; no se crea nada hasta confirmar.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026 con 20 filas inventadas; falta probar con la cartera de un cliente.'),
      c('IMP-02', 'Confirmar no se repite', 'Admin', ['Confirmar la importación.', 'Confirmar otra vez.'], 'Crea las filas listas, omite las de revisar y la segunda vez se rechaza.', 'Alta', 'auto', 'ok'),
      c('IMP-03', 'Archivos inválidos', 'Admin', ['Subir un .xls viejo, un archivo vacío y uno sin columnas obligatorias.'], 'Cada caso se informa con el motivo.', 'Media', 'auto', 'ok'),
    ],
  },
  {
    clave: 'MED', nombre: 'Fotos, planos y control de llaves', bloque: 'Fase 2 · bloque 4',
    resumen: 'Fotos en WebP sin GPS, con marca de agua, portada y orden; llaveros con retiro, devolución, extravío y aviso de vencidas.',
    archivos: 'tests/integracion/medios-llaves.test.ts · tests/unit/imagenes.test.ts',
    casos: [
      c('MED-01', 'Subir fotos desde el celular', 'Agente', ['Desde el celular, abrir la ficha y subir 3 fotos.'], 'La primera queda de portada; se guardan sin GPS y con marca de agua.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026 a 375 px en el navegador, con fotos con GPS de prueba. Con un teléfono, en APP-10.'),
      c('MED-02', 'Borrar la portada', 'Agente', ['Borrar la foto de portada.'], 'La siguiente pasa a ser portada y se borran los archivos.', 'Media', 'auto', 'ok'),
      c('MED-03', 'Retiro y devolución de llave', 'Agente', ['Retirar una llave sin decir quién.', 'Retirarla bien con devolución prevista para ayer.'], 'Sin responsable se rechaza; la vencida aparece primero en el tablero y avisa una sola vez.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026. Una devolución prevista para ayer no se deja cargar, así que el vencimiento se simuló en la base.'),
      c('MED-04', 'El portal no sirve fotos de no publicadas', 'Visitante', ['Pedir la URL de una foto de una propiedad en borrador.'], '404.', 'Alta', 'auto', 'ok'),
    ],
  },
  {
    clave: 'POR', nombre: 'Portal público', bloque: 'Fase 2 · bloque 5',
    resumen: 'Inicio, búsqueda con filtros, lista y mapa con clustering, ficha con galería, WhatsApp, SEO, cuentas del portal e ingreso con Google.',
    archivos: 'tests/integracion/portal-busqueda.test.ts · portal.test.ts · google.test.ts · tests/unit/portal-busqueda.test.ts',
    casos: [
      c('POR-01', 'Buscar con filtros y mapa', 'Visitante', ['/buscar › venta, departamento, 2 ambientes, hasta USD 150.000.', 'Mover el mapa.'], 'Lista y mapa coinciden; la URL guarda los filtros y se puede compartir.', 'Alta', 'ambas', 'ok', 'Verificado el 14/12/2026 con el mapa de MapTiler, en escritorio y a 375 px: grupos, pines, "Buscar en esta zona" y filtros en la URL.'),
      c('POR-02', 'Solo lo publicado, sin dirección', 'Visitante', ['Abrir una ficha.', 'Probar la URL de una propiedad en borrador.'], 'Nunca aparece la dirección exacta; la no publicada da 404.', 'Alta', 'auto', 'ok'),
      c('POR-03', 'Ficha en el celular', 'Visitante', ['Abrir una ficha a 375 px.', 'Tocar WhatsApp.'], 'Galería y datos legibles sin desplazamiento horizontal; WhatsApp abre con el código prellenado.', 'Alta', 'manual', 'ok', 'Verificado el 14/12/2026 a 375 px; el enlace de WhatsApp lleva el código.'),
      c('POR-04', 'Registro y verificación de cuenta', 'Visitante', ['Registrarse.', 'Intentar ingresar sin verificar.', 'Abrir el enlace del correo.'], 'Sin verificar no ingresa; con el enlace queda con sesión.', 'Media', 'ambas', 'ok', 'Registro y enlace del correo verificados en el navegador el 13/12/2026; el ingreso sin verificar, por la prueba automática.'),
      c('POR-05', 'Ingreso con Google', 'Visitante', ['Continuar con Google.'], 'La primera vez crea la cuenta verificada; la siguiente entra a la misma.', 'Media', 'ambas', 'pendiente', 'Necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en .env.local.'),
      c('POR-06', 'SEO', 'Visitante', ['Abrir /sitemap.xml y /robots.txt.'], 'El sitemap lista solo fichas publicadas.', 'Baja', 'manual', 'ok', 'Verificado el 14/12/2026. Fuera de producción, robots.txt bloquea todo a propósito.'),
      c('POR-07', 'Ficha en PDF', 'Visitante', ['Ficha de una propiedad publicada › "Ver la ficha en PDF".', 'Escanear el QR.', 'Pedir el PDF de una propiedad sin publicar.'], 'PDF con la marca: portada, precios, características, descripción, hasta 6 fotos más y 2 planos, contacto en el pie y QR a la ficha. Nunca la dirección exacta. Sin publicar responde 404. Cuenta una descarga por visitante y día.', 'Alta', 'ambas', 'ok', 'Revisado a la vista el 13/12/2026 con fotos de muestra; falta escanear el QR con un teléfono.'),
      c('POR-08', 'Ficha en PDF desde el panel', 'Agente', ['Propiedades › una publicada › "Ficha en PDF".'], 'Es la misma ficha, sin sumar a las estadísticas. Respeta el alcance de cada rol; el botón aparece solo si está publicada.', 'Media', 'ambas', 'ok'),
      c('POR-09', 'Orden por precio con pesos y dólares', 'Visitante', ['/buscar › alquiler, con avisos en pesos y en dólares.', 'Ordenar por menor y por mayor precio.'], 'Compara las dos monedas con el dólar MEP vigente. Las que no muestran precio quedan al final. Sin cotización cargada no se mezclan: primero dólares, después pesos.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026.'),
      c('POR-10', 'Precio de la operación buscada', 'Visitante', ['Buscar alquileres habiendo una propiedad en venta y alquiler.', 'Buscar ventas.'], 'La tarjeta y el mapa destacan el precio de lo que se buscó; el otro queda en chico. Sin elegir operación, primero la venta.', 'Alta', 'ambas', 'ok', 'Tarjeta verificada en el navegador el 14/12/2026; el mapa, por la prueba automática.'),
    ],
  },
  {
    clave: 'CRM', nombre: 'CRM: consultas, personas y oportunidades', bloque: 'Fase 2 · bloque 6',
    resumen: 'Consultas del portal, de la API de entrada y cargadas a mano → personas sin duplicar → oportunidades en los embudos Demanda y Captación, con asignación automática, ficha 360, tareas, SLA de primera respuesta y avisos.',
    archivos: 'tests/integracion/crm.test.ts · tests/unit/crm.test.ts',
    casos: [
      c('CRM-01', 'Consulta desde la ficha del portal', 'Visitante', ['Abrir una ficha publicada.', '"O dejanos tus datos" › completar y aceptar el consentimiento.'], 'Mensaje de éxito; se crea la persona y una oportunidad en Demanda asignada al captador, con aviso en la campana.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('CRM-02', 'Pedido de tasación desde /tasar', 'Visitante', ['Abrir /tasar.', 'Completar tipo, dirección y datos.'], 'Oportunidad en el embudo Captación, etapa inicial, con el mensaje armado.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('CRM-03', 'La misma persona escrita distinto no se duplica', 'Visitante / Agente', ['Consultar con "221 555-0101".', 'Consultar otra vez con "+54 9 221 5550101".'], 'Una sola persona; la segunda consulta se suma a la oportunidad abierta. A mano: "Ya existe…".', 'Alta', 'ambas', 'ok'),
      c('CRM-04', 'Robots y abuso', 'Visitante', ['Completar el campo trampa.', 'Enviar 6 consultas en una hora.'], 'El robot recibe "ok" sin guardar nada; la sexta consulta se rechaza.', 'Alta', 'auto', 'ok'),
      c('CRM-05', 'Tablero Kanban de Demanda y Captación', 'Agente', ['Abrir /captacion.', 'Mover una tarjeta a "Tasación agendada".'], 'La tarjeta cambia de columna, queda en el historial y cuenta como primer contacto. El tablero no desborda la página.', 'Alta', 'ambas', 'ok', 'Verificado a 1280 px el 08/12/2026.'),
      c('CRM-06', 'Perdida exige motivo', 'Agente', ['Mover a Perdida sin motivo.'], 'Pide el motivo; sin motivo no se mueve.', 'Media', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026.'),
      c('CRM-07', 'Alcance: otro agente no la ve', 'Agente', ['Abrir la ficha de una persona de otro agente por URL.'], '404 (no revela que existe).', 'Alta', 'auto', 'ok'),
      c('CRM-08', 'Reasignar solo con permiso', 'Agente / Admin', ['Como agente, intentar reasignar.', 'Como admin, reasignar.'], 'El agente no tiene la opción; el admin sí y el nuevo responsable recibe el aviso.', 'Alta', 'auto', 'ok'),
      c('CRM-09', 'Ficha 360', 'Agente', ['Abrir una persona.', 'Registrar una llamada saliente.', 'Agregar qué busca.'], 'Datos, consentimientos, línea de tiempo y consultas; la llamada marca primer contacto; WhatsApp abre wa.me con el número normalizado.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('CRM-10', 'SLA de primera respuesta', 'Sistema', ['Dejar una consulta sin responder más allá del plazo.', 'Correr pnpm worker.'], 'Se crea una sola tarea de seguimiento y se avisa; el primer contacto la cierra.', 'Alta', 'ambas', 'ok', 'Verificado con el worker el 14/12/2026.'),
      c('CRM-11', 'Panel con lo pendiente', 'Agente / Admin', ['Abrir /panel en escritorio y en celular.'], 'KPIs, consultas sin responder con el semáforo del plazo, tareas y embudo de 30 días.', 'Media', 'manual', 'ok', 'Verificado en escritorio y 375 px el 08/12/2026.'),
      c('CRM-12', 'Reglas de asignación', 'Admin', ['Asignación y plazos › agregar una regla por canal sin responsable.', 'Completar el responsable y guardar.'], 'Sin responsable avisa al lado de la regla; guardada, las consultas de ese canal van a esa persona. El agente no la ve.', 'Alta', 'ambas', 'ok'),
      c('CRM-13', 'API de entrada (n8n, Zernio)', 'Integración', ['Integraciones › crear token.', 'POST /api/v1/entrada/consultas con Bearer.', 'Repetir con la misma Idempotency-Key.', 'Revocar el token.'], '201 la primera vez, la misma respuesta sin duplicar al repetir, 401/403 sin token o sin alcance, 401 revocado. El token se muestra una sola vez.', 'Alta', 'ambas', 'ok', 'Probado con datos simulados; Zernio real todavía no.'),
      c('CRM-14', 'WhatsApp saliente por la API cumple el SLA', 'Integración', ['POST /api/v1/entrada/interacciones con un mensaje saliente.'], 'Se agrega a la línea de tiempo y marca primer contacto; los repetidos no se duplican.', 'Alta', 'auto', 'ok'),
      c('CRM-15', 'Campana de avisos', 'Agente', ['Recibir una consulta nueva.', 'Abrir la campana.'], 'Muestra el aviso con enlace a la ficha; al abrirla quedan leídos. No se sale de la pantalla.', 'Media', 'manual', 'ok'),
    ],
  },
  {
    clave: 'AGE', nombre: 'Agenda de visitas', bloque: 'Fase 2 · bloque 7',
    resumen: 'Visitas agendadas desde la ficha o la agenda, sin superposiciones por agente, con confirmación y recordatorio por correo, enlace para que el interesado confirme o cancele, y devolución post-visita con interés 1 a 5.',
    archivos: 'tests/integracion/agenda.test.ts · tests/unit/agenda.test.ts',
    casos: [
      c('AGE-01', 'Agendar una visita desde la ficha', 'Agente', ['Abrir una persona con una oportunidad de Demanda.', '"Agendar visita" › día, hora y duración › Agendar.'], 'La propiedad viene sugerida; la visita aparece "Sin confirmar", la oportunidad pasa a "Visita programada" y se encola el correo de confirmación.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('AGE-02', 'Conflicto de horario', 'Agente', ['Agendar dos visitas del mismo agente que se pisan.', 'Agendar una que empieza justo cuando termina la otra.'], 'La primera se rechaza con el horario que choca; la contigua se acepta. Otro agente a la misma hora no choca.', 'Alta', 'auto', 'ok'),
      c('AGE-03', 'Agenda semanal', 'Agente / Admin', ['Abrir /agenda en escritorio y en celular.', 'Cambiar de semana y filtrar por agente.'], 'Grilla de horas en escritorio, lista por día en 375 px; el estado se distingue por color y forma del borde, con referencias.', 'Media', 'manual', 'ok', 'Verificado a 1280 y 375 px el 08/12/2026.'),
      c('AGE-04', 'El interesado confirma desde el enlace', 'Interesado', ['Abrir el enlace del correo.', '"Confirmo que voy".'], 'Sin cuenta. La dirección exacta aparece recién al confirmar; el agente recibe el aviso y queda en la línea de tiempo.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('AGE-05', 'El interesado cancela desde el enlace', 'Interesado', ['"No voy a poder ir" › "Sí, cancelar la visita".'], 'Pide confirmar antes de cancelar; la visita queda cancelada por el interesado y se avisa al agente.', 'Alta', 'ambas', 'ok', 'Paso de confirmación revisado a 375 px; la cancelación la cubre la prueba automática.'),
      c('AGE-06', 'Reprogramar invalida el enlace anterior', 'Agente', ['Reprogramar una visita avisando por correo.', 'Abrir el enlace viejo.'], 'El enlace viejo dice que no es válido; el correo nuevo trae otro.', 'Alta', 'auto', 'ok'),
      c('AGE-07', 'Cancelar desde el equipo exige motivo', 'Agente', ['Detalle de la visita › Cancelar visita sin motivo.'], 'Pide el motivo; con motivo se cancela y, si se marcó, se avisa por correo.', 'Media', 'auto', 'ok'),
      c('AGE-08', 'Devolución post-visita', 'Agente', ['Pasada la hora, abrir la visita › Cargar devolución.', 'Elegir "Fue" con interés y devolución para el dueño.'], 'Sin interés no deja guardar; la oportunidad pasa a "Visita realizada". "No vino" no pide interés.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 14/12/2026; "No vino", por la prueba automática.'),
      c('AGE-09', 'Recordatorio antes de la visita', 'Sistema', ['Agendar una visita para dentro de menos de 24 h (y más de 3 h).', 'Correr pnpm worker.'], 'Sale un solo recordatorio, con el mismo enlace del primer correo.', 'Media', 'ambas', 'ok', 'Verificado con el worker el 14/12/2026.'),
      c('AGE-10', 'Panel: visitas de hoy y sin devolución', 'Agente', ['Abrir /panel.'], 'Lista las visitas del día y las que esperan devolución, con enlace a la agenda.', 'Media', 'manual', 'ok', 'Verificado el 08/12/2026.'),
      c('AGE-11', 'Alcance de la agenda', 'Agente', ['Como agente, pedir la agenda de otro agente o actuar sobre su visita.'], 'Solo ve y gestiona lo propio; agendar para otro requiere permiso de asignar.', 'Alta', 'auto', 'ok'),
    ],
  },
  {
    clave: 'ENV', nombre: 'Propiedades enviadas', bloque: 'Fase 2 · bloque 7',
    resumen: 'Selección de hasta 12 propiedades publicadas para un interesado, por correo, WhatsApp o enlace, con un enlace firmado que registra la apertura y lo que le interesa.',
    archivos: 'tests/integracion/agenda.test.ts',
    casos: [
      c('ENV-01', 'Enviar una selección por enlace', 'Agente', ['Ficha › "Enviar propiedades".', 'Elegir sugeridas › "Copiar enlace" › Enviar.'], 'Sugiere publicadas que coinciden con lo que busca; el enlace se muestra una sola vez y queda la lista de enviadas en la oportunidad.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('ENV-02', 'Enviar por correo o WhatsApp', 'Agente', ['Elegir "Correo" o "WhatsApp".'], 'El correo se encola con el enlace; WhatsApp abre wa.me con el texto armado. Sin correo o sin teléfono, ese canal no se puede elegir.', 'Alta', 'ambas', 'ok', 'WhatsApp no se abrió en el navegador de prueba.'),
      c('ENV-03', 'El interesado abre y reacciona', 'Interesado', ['Abrir el enlace en el celular.', 'Marcar "Quiero visitarla".'], 'Ve las tarjetas del portal; la primera apertura y la reacción avisan al responsable y quedan en la ficha.', 'Alta', 'ambas', 'ok', 'Verificado a 375 px el 08/12/2026.'),
      c('ENV-04', 'Alcance y enlaces inválidos', 'Agente / Visitante', ['Enviar desde una oportunidad de otro agente.', 'Abrir un enlace inventado.'], 'La oportunidad ajena da 404; el enlace inventado muestra "El enlace venció".', 'Alta', 'auto', 'ok'),
    ],
  },
  {
    clave: 'TAS', nombre: 'Tasación con ACM e informe PDF', bloque: 'Fase 2 · bloque 8',
    resumen: 'Tasación agendada desde la oportunidad de captación (crea la propiedad en borrador si hace falta), comparables de la cartera y externos con ajuste, cálculo por m² con mediana y cuartiles, valores corregibles e informe PDF versionado con la marca.',
    archivos: 'tests/integracion/tasaciones.test.ts · tests/unit/tasaciones.test.ts',
    casos: [
      c('TAS-01', 'Agendar tasación crea la propiedad en borrador', 'Agente / Tasador', ['Ficha del propietario › oportunidad de Captación sin propiedad.', '"Agendar tasación" › tipo, barrio, calle y altura, día y hora, tasador › Agendar.'], 'Se crea la propiedad en borrador a nombre de quien atiende la captación, con la dirección; la oportunidad pasa a "Tasación agendada", queda la nota en la línea de tiempo y se avisa al tasador si es otro.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026 (se creó P-0002).'),
      c('TAS-02', 'Validaciones al agendar', 'Agente', ['Agendar sin tipo, sin barrio o sin calle.', 'Agendar una segunda tasación en la misma oportunidad.', 'Agendar desde una oportunidad de Demanda.'], 'Marca cada campo que falta; no deja dos tasaciones abiertas ni tasar desde Demanda.', 'Alta', 'ambas', 'ok', 'Errores por campo revisados en el navegador.'),
      c('TAS-03', 'Conflicto de horario del tasador', 'Tasador', ['Agendar una tasación que se pisa con otra tasación o con una visita del mismo tasador.'], 'Se rechaza indicando con qué se pisa; las visitas también chequean contra las tasaciones.', 'Alta', 'auto', 'ok'),
      c('TAS-04', 'El tablero exige la tasación', 'Agente', ['Mover a mano una oportunidad a "Tasación agendada" o a "Tasada" sin tasación.'], 'No deja: pide agendar la tasación o cargar los valores.', 'Alta', 'auto', 'ok'),
      c('TAS-05', 'Comparables de la cartera y externos', 'Tasador', ['Abrir la tasación › "Sugeridos de la cartera" › Agregar.', '"+ Comparable externo" con fuente, superficie, precio y moneda.'], 'Sugiere propiedades del mismo tipo y operación en la zona o alrededores, con precio y superficie; de la cartera se guarda solo la zona (no la dirección exacta). Hasta 20 comparables.', 'Alta', 'ambas', 'ok', 'Externos verificados en el navegador; la cartera de prueba no tenía propiedades con superficie (cubierto por la prueba automática).'),
      c('TAS-06', 'Cálculo por m² en vivo', 'Tasador', ['Cambiar el ajuste % de un comparable.', 'Cargar uno en pesos.'], 'El m² ajustado, la mediana, los cuartiles y la propuesta se recalculan al instante; el de pesos se convierte con el dólar MEP del día (o el que se cargue). Con menos de 3 comparables avisa.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('TAS-07', 'Valores y conclusiones', 'Tasador', ['"Usar los valores del cálculo", corregir si hace falta, conclusiones › Guardar valores.'], 'Exige los tres valores (o ninguno) con mínimo ≤ sugerido ≤ máximo; muestra cuánto se aparta lo que pretende el propietario. La tasación pasa a "Con valores".', 'Alta', 'ambas', 'ok', 'Verificado en el navegador el 08/12/2026.'),
      c('TAS-08', 'Informe PDF con la marca', 'Tasador', ['"Generar el informe PDF".', 'Abrir el enlace de la versión.', 'Generarlo otra vez.'], 'PDF A4 con logo y colores de la marca, valores, datos de la propiedad, comparables, método, conclusiones y aviso legal. Cada versión se conserva; la oportunidad pasa a "Tasada".', 'Alta', 'ambas', 'ok', 'Revisado el PDF (v1 y v2) el 08/12/2026.'),
      c('TAS-09', 'Reprogramar y cancelar', 'Tasador', ['Reprogramar una tasación agendada.', 'Cancelar con motivo.', 'Intentar cancelar una informada.'], 'Reprogramar avisa al tasador; cancelar deja el registro y permite agendar otra; una informada no se cancela ni se reprograma.', 'Media', 'ambas', 'ok', 'Reprogramar y cancelar verificados en el navegador el 08/12/2026; lo de la informada, por la prueba automática.'),
      c('TAS-10', 'Tasaciones en la agenda y listado', 'Tasador / Admin', ['Abrir /agenda en la semana de la tasación (1280 y 375 px).', 'Abrir /tasaciones y sus pestañas.'], 'La tasación aparece con trama rayada y en la leyenda, y abre su pantalla; el listado separa en curso, informadas y canceladas.', 'Media', 'manual', 'ok', 'Verificado a 1280 y 375 px el 08/12/2026.'),
      c('TAS-11', 'Alcance de tasaciones', 'Agente', ['Como agente sin permiso de tasaciones, abrir /tasaciones o una tasación por URL.'], 'No tiene el menú y la tasación responde 404; el tasador ve y gestiona las suyas.', 'Alta', 'auto', 'ok'),
    ],
  },
  {
    clave: 'APP', nombre: 'App del agente', bloque: 'Fase 2 · bloque 9',
    resumen: 'El mismo panel, instalable en el celular con la marca de la inmobiliaria: Mi día, ficha para la calle, fotos con la cámara, llaves y devolución al salir. Necesita señal: sin conexión avisa y deja reintentar.',
    archivos: 'tests/integracion/app-agente.test.ts · tests/unit/app-agente.test.ts',
    casos: [
      c('APP-01', 'Mi día muestra solo lo propio', 'Agente', ['Entrar a Mi día en el celular.', 'Cambiar de día con ‹ y ›.'], 'Visitas y tasaciones a su cargo, en orden y con la que sigue abierta; las canceladas no aparecen. Arriba, las devoluciones que faltan.', 'Alta', 'ambas', 'ok', 'Verificado a 375 px el 13/12/2026.'),
      c('APP-02', 'Cómo llegar, WhatsApp y llamar', 'Agente', ['Abrir una visita › tocar cada botón.'], 'Abre el mapa con la dirección (o el punto, si la posición exacta está confirmada), el chat con el interesado y el teléfono.', 'Alta', 'ambas', 'pendiente', 'Los tres enlaces llevan al punto, al chat y al teléfono correctos (verificado el 14/12/2026); falta abrirlos en un teléfono.'),
      c('APP-03', 'Fotos desde el celular', 'Agente', ['"Sacar foto" o "De la galería".'], 'Se suben a la propiedad sin la ubicación GPS y avisa cuántas se sumaron.', 'Alta', 'ambas', 'ok', 'Galería verificada en el navegador; falta la cámara en un teléfono (APP-10).'),
      c('APP-04', 'Retirar y devolver la llave', 'Agente', ['"La retiré" antes de la visita.', '"La devolví" al volver.'], 'Queda a su nombre con plazo de 3 horas después de la visita; al devolver, vuelve a la oficina. En una propiedad que captó otra persona ve dónde está, pero no la mueve.', 'Alta', 'ambas', 'ok', 'Verificado en el navegador y en la base.'),
      c('APP-05', 'Devolución al salir', 'Agente', ['"Cargar devolución" › Guardar sin elegir interés.', 'Elegir interés, marcar que devolvió la llave y guardar.'], 'Pide el interés; después guarda, registra la llave y vuelve a Mi día con la siguiente visita abierta.', 'Alta', 'ambas', 'ok', 'La casilla de la llave viene sin marcar.'),
      c('APP-06', 'Ficha para la calle', 'Agente', ['"Ver ficha" desde la visita.', 'Como agente, abrir la de una propiedad ajena con y sin visita propia.'], 'Solo lectura: precio, fotos, características y descripción. La ajena se ve solo si tiene una visita ahí; si no, "No encontramos esa página".', 'Alta', 'ambas', 'ok'),
      c('APP-07', 'Reprogramar o cancelar', 'Agente', ['"Reprogramar o cancelar" desde Mi día.'], 'Abre la agenda en esa semana con el detalle de la visita.', 'Media', 'manual', 'ok'),
      c('APP-08', 'Barra inferior y "Más"', 'Agente / Admin', ['Abrir el menú en el celular.', 'Tocar "Más" y cerrar con Escape o tocando afuera.'], 'Quedan a mano Mi día, Agenda, Propiedades y Personas; el resto en "Más".', 'Media', 'ambas', 'ok'),
      c('APP-09', 'Sin conexión', 'Agente', ['Cortar la conexión y cambiar de pantalla.'], 'Pantalla "Sin conexión" con la marca y "Reintentar". No se guarda ningún dato en el teléfono.', 'Alta', 'ambas', 'ok', 'Verificado apagando el servidor.'),
      c('APP-10', 'Instalar en un teléfono real', 'Agente', ['Entrar por HTTPS.', 'Android: "Instalar app". iPhone: Compartir › "Agregar a inicio".', 'Abrir desde el ícono y sacar una foto con la cámara.'], 'Ícono y nombre de la inmobiliaria; abre en Mi día sin la barra del navegador y respeta la muesca.', 'Alta', 'manual', 'pendiente', 'Necesita HTTPS: se prueba al publicar en el servidor.'),
    ],
  },
];

interface Defecto { id: string; caso: string; descripcion: string; severidad: 'Crítica' | 'Alta' | 'Media' | 'Baja'; estado: 'Corregido' | 'Abierto'; }

const DEFECTOS: Defecto[] = [
  { id: 'D-01', caso: 'CRM-13', descripcion: 'El vencimiento del token en Integraciones no mostraba el año.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-02', caso: 'CRM-09', descripcion: 'La consulta entrante aparecía como "Nota" en la línea de tiempo.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-03', caso: 'CRM-02', descripcion: 'El mensaje de la tasación decía "un/a casa".', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-04', caso: 'CRM-15', descripcion: 'El menú de la campana en la barra lateral podía salirse por abajo de la pantalla.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-05', caso: 'CRM-12', descripcion: 'El error de una regla sin responsable seguía visible después de quitarla.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-06', caso: 'CRM-14', descripcion: 'Un WhatsApp saliente recibido por la API no marcaba el primer contacto.', severidad: 'Alta', estado: 'Corregido' },
  { id: 'D-07', caso: '—', descripcion: 'Abierto como 127.0.0.1:3010, el modo desarrollo bloquea sus recursos y los formularios no funcionan; con localhost:3010 sí. Solo afecta a la PC.', severidad: 'Media', estado: 'Abierto' },
  { id: 'D-08', caso: 'AGE-03', descripcion: 'En la grilla semanal, una visita de 45 minutos cortaba el nombre del interesado.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-09', caso: 'AGE-01', descripcion: 'En el detalle de la visita, las etiquetas quedaban pegadas al borde del diálogo.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-10', caso: 'ENV-01', descripcion: 'En las sugeridas, el código y el título de la propiedad se partían en dos renglones.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-11', caso: 'ENV-03', descripcion: 'Con una sola propiedad, la selección decía "Marcá las que te gustan".', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-12', caso: 'AGE-04', descripcion: 'En la PC, los enlaces de los correos salen con APP_URL (127.0.0.1:3010), donde los botones no funcionan por D-07. Se corrigió con APP_URL=http://localhost:3010 en .env.local, y pnpm preparar-env ya lo deja así en instalaciones nuevas. Verificado el 13/12/2026 con el correo de confirmación del portal. En producción no aplica.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-13', caso: 'TAS-02', descripcion: 'Al agendar la tasación sin tipo ni barrio, los mensajes salían en inglés.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-14', caso: 'TAS-05', descripcion: 'En la tabla de comparables, la descripción quedaba en una columna de 100 px y cada fila ocupaba 160 px de alto.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-15', caso: 'TAS-08', descripcion: 'El informe se abría solo en una pestaña nueva y el navegador lo bloqueaba; ahora queda un enlace a la versión generada.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-16', caso: 'TAS-08', descripcion: 'En el PDF, una descripción de comparable de tres renglones se cortaba.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-17', caso: 'TAS-06', descripcion: 'En el celular, la tabla de comparables se desplazaba de costado y el ajuste quedaba fuera de la pantalla; ahora cada comparable es una tarjeta.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-18', caso: 'TAS-10', descripcion: 'En el celular no se veía el título de la ficha (dirección de la tasación, título de la propiedad): solo el nombre de la sección arriba.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-19', caso: 'APP-06', descripcion: 'En el panel, un enlace a algo borrado o ajeno mostraba la página de error en inglés.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-20', caso: 'APP-05', descripcion: 'Al guardar la devolución sin elegir el interés, el error no se distinguía del resto del texto.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-21', caso: 'POR-07', descripcion: 'En el PDF de una propiedad en venta y alquiler, el precio se superponía con el renglón siguiente.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-22', caso: 'MED-01', descripcion: 'En el celular, la ficha del panel se desplazaba de costado por el selector de archivos (apareció en el bloque 9).', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-23', caso: 'POR-03', descripcion: 'Sin teléfono ni correo cargados, la ficha decía "Pronto vas a poder consultar desde acá" arriba del formulario de consulta.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-24', caso: 'MAE-05', descripcion: 'En pantallas bajas (768 px), con todas las secciones del menú, "Avisos", "Mi cuenta" y "Cerrar sesión" quedaban fuera de la vista.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-25', caso: 'MAE-06', descripcion: 'El pie del portal y el informe de tasación no mostraban la matrícula del corredor.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-26', caso: 'POR-09', descripcion: 'El orden por precio comparaba solo el número: un alquiler de $ 950.000 aparecía como más caro que uno de USD 1.800.', severidad: 'Alta', estado: 'Corregido' },
  { id: 'D-27', caso: 'POR-10', descripcion: 'Al buscar alquileres, una propiedad también en venta mostraba en grande el precio de venta.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-28', caso: 'MAR-02', descripcion: 'La opción "Bordes" del manual de marca no se aplicaba en botones, tarjetas, campos y fotos: tenían el redondeo fijo.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-29', caso: 'USR-01', descripcion: 'Al invitar a alguien, el mensaje decía "fue invitado" sin importar el género de la persona.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-30', caso: 'INV-05', descripcion: 'No hay pantalla para marcar el punto exacto de la propiedad: el servidor lo guarda, pero la ficha no lo ofrece. Se agregó "Punto en el mapa".', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-31', caso: 'POR-01', descripcion: 'Si el servicio de mapas rechazaba la clave o no respondía, el buscador quedaba en "Cargando el mapa…" y la ficha mostraba un recuadro vacío, sin aviso.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-32', caso: 'POR-01', descripcion: 'Los textos propios del mapa (acercar, mover con dos dedos) aparecían en inglés.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-33', caso: 'POR-01', descripcion: 'El pin redondeaba los precios bajos: un alquiler de USD 1.800 decía "USD 2k".', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-34', caso: 'POR-01', descripcion: 'El botón "Buscar en esta zona" seguía a la vista después de buscar.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-35', caso: 'POR-04', descripcion: 'El ingreso y la recuperación del portal no indicaban que el equipo entra por otro lado: con su usuario, "no existe" y el correo de recuperación nunca llega.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-36', caso: 'OPS-05', descripcion: 'Gmail mostraba el logo de los correos como adjunto (logo.png) en la bandeja de entrada.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-37', caso: 'ACC-09', descripcion: 'El panel del equipo no tenía recuperación de contraseña por correo: solo un administrador podía darla, y desde el portal el pedido no llegaba a ningún lado.', severidad: 'Alta', estado: 'Corregido' },
  { id: 'D-38', caso: 'ACC-09', descripcion: 'Con el usuario del equipo en el ingreso del portal solo aparecía "Correo o contraseña incorrectos", sin indicar que el equipo entra por el panel.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-39', caso: 'ACC-09', descripcion: 'Entrar al panel desde el sitio público llevaba demasiados pasos: aviso, enlace al panel y volver a escribir correo y contraseña. Ahora una sola puerta: con datos del equipo pasa directo al código.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-40', caso: 'INV-10', descripcion: 'En el listado, las filas elegidas se dibujaban como tarjetas sueltas: la clase "elegida" ya existía con otro estilo. Se renombró a "fila-elegida".', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-41', caso: 'INV-08', descripcion: 'La ruta del PDF de la autorización declaraba "ver propiedades" y el servicio pedía "documentación privada"; lo detectó la matriz de permisos. La ruta pide ahora propiedades.documentos.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-42', caso: 'MAT-02', descripcion: 'Dos barrios de CABA linderos (Palermo y Belgrano) cuelgan de comunas distintas, así que "vecina = mismo padre" no los acercaba y la propiedad quedaba afuera. Ahora también es vecina la zona con el centro a 4 km o menos.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-43', caso: 'CTA-02', descripcion: 'Las páginas nuevas del sitio (Mi cuenta, Comparar y la de dejar de recibir alertas) no estaban entre las públicas y mandaban al login del equipo.', severidad: 'Alta', estado: 'Corregido' },
  { id: 'D-44', caso: 'CTA-01', descripcion: 'Cada página con tarjetas pedía las guardadas y el visitante sin cuenta veía un error 401 en la consola. Ahora responde "sin sesión" sin error.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-45', caso: 'CTA-03', descripcion: 'En el celular, el rótulo "Sin fotos" se encimaba con otra columna y los rótulos de filas ocupaban media pantalla. Ahora quedan dentro de su foto y angostos.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-46', caso: 'AGE-03', descripcion: 'En la cabecera de la agenda, el rótulo "De" bajaba el selector del equipo y los controles de arriba a la derecha quedaban a distinta altura. Ahora los tres miden 44 px y están alineados (el rótulo queda para lectores de pantalla).', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-47', caso: 'EST-02', descripcion: 'El día de cada visitante y el "una vez por día" se tomaban en hora UTC: de 21 a 24 de Argentina una misma persona podía contar dos veces. Ahora es el día de Argentina.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-48', caso: 'EST-02', descripcion: 'Las vistas y descargas del propio equipo revisando el sitio contaban como interés de clientes. Ahora no cuentan con la sesión del equipo abierta.', severidad: 'Media', estado: 'Corregido' },
  { id: 'D-49', caso: 'PROP-01', descripcion: 'En los diálogos de acceso al sitio, quitar titular y revocar autorización el texto quedaba pegado al borde. Ahora tiene su margen.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-50', caso: 'PROP-07', descripcion: 'El indicador de pasos del asistente tomaba el estilo de los pasos del ingreso del equipo y se veía como píldoras. Ahora tiene su propio estilo.', severidad: 'Baja', estado: 'Corregido' },
  { id: 'D-51', caso: 'PROP-02', descripcion: 'Al entrar a Mi cuenta por un enlace a una sección, el título quedaba tapado por la cabecera fija. Ahora deja el espacio.', severidad: 'Baja', estado: 'Corregido' },
];

// ——— Render ———

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const b64 = (ruta: string) => readFileSync(join(RAIZ, ruta)).toString('base64');
const fuente = (familia: string, peso: number, archivo: string) =>
  `@font-face{font-family:'${familia}';font-weight:${peso};font-style:normal;font-display:swap;src:url(data:font/ttf;base64,${b64('public/fonts/' + archivo)}) format('truetype')}`;

const ESTADO: Record<Estado, [string, string]> = {
  ok: ['Aprobado', 'ok'], pendiente: ['Por ejecutar', 'pend'], falla: ['Falla', 'falla'], futuro: ['Bloque futuro', 'fut'],
};
const COBERTURA: Record<Cobertura, string> = { auto: 'Automatizada', manual: 'Manual', ambas: 'Automatizada + manual' };

const todos = MODULOS.flatMap((m) => m.casos);
const cuenta = (e: Estado) => todos.filter((x) => x.estado === e).length;
const vigentes = todos.filter((x) => x.estado !== 'futuro').length;

const filaModulo = (m: Modulo) => {
  const v = m.casos.filter((x) => x.estado !== 'futuro');
  const ok = v.filter((x) => x.estado === 'ok').length;
  const pct = v.length ? Math.round((ok / v.length) * 100) : 0;
  return `<tr><td><a href="#${m.clave}">${m.clave}</a></td><td>${esc(m.nombre)}</td><td>${esc(m.bloque)}</td><td class="num">${m.casos.length}</td>
<td><div class="barra" role="img" aria-label="${ok} de ${v.length} aprobados"><span style="width:${pct}%"></span></div><span class="barra-num">${v.length ? `${ok}/${v.length}` : '—'}</span></td></tr>`;
};

const tarjetaCaso = (k: Caso) => `<article class="caso">
<header><span class="id">${k.id}</span><h4>${esc(k.titulo)}</h4><span class="chip ${ESTADO[k.estado][1]}">${ESTADO[k.estado][0]}</span></header>
<dl class="meta"><div><dt>Rol</dt><dd>${esc(k.rol)}</dd></div><div><dt>Prioridad</dt><dd>${k.prioridad}</dd></div><div><dt>Cobertura</dt><dd>${COBERTURA[k.cobertura]}</dd></div></dl>
<div class="cuerpo-caso"><div><h5>Pasos</h5><ol>${k.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>
<div><h5>Resultado esperado</h5><p>${esc(k.esperado)}</p>${k.nota ? `<p class="nota">${esc(k.nota)}</p>` : ''}</div></div>
</article>`;

const seccionModulo = (m: Modulo, i: number) => `<section class="modulo" id="${m.clave}">
<div class="mod-cab"><span class="mod-num">${i + 5}</span><div><h2 class="mod-tit">${esc(m.nombre)}</h2><p class="bloque">${esc(m.bloque)} · ${m.casos.length} casos</p></div></div>
<p class="resumen">${esc(m.resumen)}</p>
${m.archivos ? `<p class="archivos"><span>Pruebas automáticas:</span> <code>${esc(m.archivos)}</code></p>` : ''}
${m.casos.map(tarjetaCaso).join('\n')}
</section>`;

const CSS = `
${fuente('Sora', 600, 'Sora-SemiBold.ttf')}
${fuente('Sora', 700, 'Sora-Bold.ttf')}
${fuente('Inter', 400, 'Inter_18pt-Regular.ttf')}
${fuente('Inter', 600, 'Inter_18pt-SemiBold.ttf')}
:root{--azul:#142B4A;--cian:#16B8D4;--cian-texto:#0F8194;--fondo:#F1F5F9;--texto:#334155;--suave:#667180;--borde:#D5D9DE;--azul-suave:#E8EAED;
--ok:#16794A;--ok-fondo:#E3F4EA;--pend:#8A5A00;--pend-fondo:#FFF3D6;--falla:#B42318;--falla-fondo:#FDE7E5;--fut:#475569;--fut-fondo:#E9EEF4}
*{box-sizing:border-box}
html{background:var(--fondo)}
body{margin:0;color:var(--texto);font:400 15px/1.6 Inter,Arial,sans-serif}
a{color:var(--cian-texto)}
a:focus-visible{outline:3px solid #129BB2;outline-offset:2px}
h1,h2,h3,h4{font-family:Sora,Arial,sans-serif;color:var(--azul);line-height:1.25;margin:0}
.hoja{max-width:1040px;margin:0 auto;padding:0 32px 64px}
.portada{background:var(--azul);color:#fff;position:relative;overflow:hidden}
.portada .hoja{padding-top:40px;padding-bottom:56px}
.portada img{height:40px;display:block}
.portada .doc{margin:72px 0 8px;color:var(--cian);font:600 15px Sora,Arial}
.portada h1{color:#fff;font-size:52px;letter-spacing:-.02em;max-width:12ch}
.portada .bajada{margin:16px 0 40px;max-width:58ch;color:#D7E0EA;font-size:17px}
.portada::after{content:'';position:absolute;right:-120px;top:-120px;width:420px;height:420px;border:56px solid var(--cian);border-radius:50%;opacity:.16}
.ficha{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:rgba(255,255,255,.18);border-radius:10px;overflow:hidden;max-width:820px}
.ficha div{background:#1B3760;padding:14px 16px}
.ficha dt{font-size:12.5px;color:#AFC0D3}.ficha dd{margin:2px 0 0;font:600 15px Sora,Arial;color:#fff}
.franja{height:6px;background:var(--cian)}
main section{margin-top:48px}
h2{font-size:26px;margin-bottom:12px;padding-bottom:10px;border-bottom:2px solid var(--azul)}
h2 small{font:400 15px Inter,Arial;color:var(--suave);margin-left:8px}
p{max-width:75ch}
.indice{columns:2;column-gap:40px;padding-left:20px}
.indice li{margin:2px 0}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin:20px 0}
.kpi{background:#fff;border:1px solid var(--borde);border-radius:10px;padding:16px 18px;border-top:4px solid var(--azul)}
.kpi.cian{border-top-color:var(--cian)}
.kpi b{display:block;font:700 34px/1.1 Sora,Arial;color:var(--azul)}
.kpi span{font-size:14px;color:var(--suave)}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--borde);border-radius:10px;overflow:hidden;font-size:14.5px}
th{background:var(--azul);color:#fff;text-align:left;font:600 13.5px Sora,Arial;padding:10px 12px}
td{padding:9px 12px;border-top:1px solid var(--borde);vertical-align:top}
tr:nth-child(even) td{background:#F8FAFC}
td.num{text-align:right;font-variant-numeric:tabular-nums}
.barra{display:inline-block;width:120px;height:8px;background:var(--azul-suave);border-radius:4px;overflow:hidden;vertical-align:middle;margin-right:8px}
.barra span{display:block;height:100%;background:var(--cian)}
.barra-num{font-variant-numeric:tabular-nums;font-size:13.5px}
.dos{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.panel{background:#fff;border:1px solid var(--borde);border-radius:10px;padding:18px 20px}
.panel h3{font-size:17px;margin-bottom:8px}
.panel ul{margin:0;padding-left:20px}
.panel li{margin:4px 0}
.modulo{margin-top:56px}
.mod-cab{display:flex;align-items:center;gap:14px;margin-bottom:10px}
.mod-num{display:grid;place-items:center;width:44px;height:44px;border-radius:10px;background:var(--azul);color:#fff;font:700 15px Sora,Arial;flex:none}
.mod-cab h2.mod-tit{font-size:22px;border:0;padding:0;margin:0}
.bloque{margin:0;color:var(--suave);font-size:14px}
.resumen{margin:6px 0 4px}
.archivos{font-size:13.5px;color:var(--suave)}
.archivos span{font-weight:600}
code{font:13px Consolas,monospace;background:var(--azul-suave);padding:1px 5px;border-radius:4px;color:var(--azul)}
.caso{background:#fff;border:1px solid var(--borde);border-left:4px solid var(--cian);border-radius:10px;padding:14px 18px;margin-top:12px;break-inside:avoid}
.caso header{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.caso .id{font:700 13.5px Sora,Arial;color:var(--cian-texto);flex:none}
.caso h4{font-size:16.5px;flex:1;min-width:16ch}
.chip{font:600 12.5px Inter,Arial;padding:2px 10px;border-radius:999px;white-space:nowrap}
.chip.ok{background:var(--ok-fondo);color:var(--ok)}.chip.pend{background:var(--pend-fondo);color:var(--pend)}
.chip.falla{background:var(--falla-fondo);color:var(--falla)}.chip.fut{background:var(--fut-fondo);color:var(--fut)}
.meta{display:flex;gap:24px;flex-wrap:wrap;margin:6px 0 8px;font-size:13.5px}
.meta div{display:flex;gap:6px}.meta dt{color:var(--suave)}.meta dd{margin:0;font-weight:600}
.cuerpo-caso{display:grid;grid-template-columns:1.2fr 1fr;gap:24px;border-top:1px solid var(--borde);padding-top:8px}
h5{font:600 13.5px Sora,Arial;color:var(--azul);margin:0 0 4px}
.cuerpo-caso ol{margin:0;padding-left:20px}.cuerpo-caso p{margin:0}
.nota{margin-top:8px!important;font-size:13.5px;color:var(--suave);border-left:3px solid var(--cian);padding-left:8px}
.sev{font-weight:600}
.pie{margin-top:64px;padding-top:16px;border-top:1px solid var(--borde);font-size:13px;color:var(--suave);display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
@media (max-width:760px){.hoja{padding:0 18px 48px}.portada h1{font-size:36px}.ficha,.kpis{grid-template-columns:1fr 1fr}.dos,.cuerpo-caso{grid-template-columns:1fr}.indice{columns:1}
table{display:block;overflow-x:auto}}
@media print{html{background:#fff}.portada{-webkit-print-color-adjust:exact;print-color-adjust:exact;break-after:page}
th,.chip,.mod-num,.barra span,.kpi,.franja{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.modulo{break-before:page}main section{margin-top:28px}a{color:inherit;text-decoration:none}@page{margin:16mm 14mm}}
`;

const html = `<!DOCTYPE html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>VectixIA Inmora · Plan de prueba v${VERSION}</title>
<style>${CSS}</style>
</head>
<body>
<header class="portada">
<div class="hoja">
<img src="data:image/png;base64,${b64('public/marca/logo-vectixia-blanco.png')}" alt="VectixIA">
<p class="doc">Plan de prueba · versión ${VERSION}</p>
<h1>VectixIA Inmora</h1>
<p class="bajada">Qué se prueba, cómo y con qué resultado, módulo por módulo. Se actualiza al cerrar cada bloque de desarrollo.</p>
<dl class="ficha">
<div><dt>Fecha</dt><dd>${FECHA}</dd></div>
<div><dt>Alcance</dt><dd>Fase 1 y Fase 2, bloques 1 a 8</dd></div>
<div><dt>Ambiente</dt><dd>PC local</dd></div>
<div><dt>Pruebas automáticas</dt><dd>379 en verde</dd></div>
</dl>
</div>
</header>
<div class="franja"></div>
<main class="hoja">

<section>
<h2>Índice</h2>
<ol class="indice">
<li><a href="#objetivo">Objetivo y alcance</a></li>
<li><a href="#estrategia">Estrategia y ambiente</a></li>
<li><a href="#criterios">Criterios y severidades</a></li>
<li><a href="#estado">Estado general</a></li>
${MODULOS.map((m, i) => `<li value="${i + 5}"><a href="#${m.clave}">${esc(m.nombre)}</a></li>`).join('')}
<li value="${MODULOS.length + 5}"><a href="#defectos">Registro de defectos</a></li>
</ol>
</section>

<section id="objetivo">
<h2>1. Objetivo y alcance</h2>
<p>Confirmar que lo construido hasta el bloque 8 de la Fase 2 cumple el Alcance Funcional y el Plan Detallado antes del piloto: que cada rol ve y hace solo lo que le corresponde, que los datos personales quedan protegidos y que el recorrido comercial (captar y tasar → publicar → recibir consultas → responder a tiempo → mostrar y visitar) funciona de punta a punta, en escritorio y en el celular.</p>
<div class="dos">
<div class="panel"><h3>Entra</h3><ul>
<li>Ingreso, roles y permisos, marca, cola de correos y respaldos (Fase 1).</li>
<li>Maestros, inventario, importación, fotos y llaves, portal, CRM, agenda de visitas y propiedades enviadas (Fase 2, bloques 1 a 7).</li>
<li>Seguridad: alcance por rol, CSRF, abuso de formularios públicos, tokens de la API de entrada y enlaces firmados de visitas y selecciones.</li>
<li>Uso en celular (375 px) de portal, panel, CRM, agenda y enlaces del interesado.</li>
</ul></div>
<div class="panel"><h3>No entra todavía</h3><ul>
<li>Tasación con ACM y app del agente (bloques 8 y 9; ya listados como casos futuros).</li>
<li>Integración real con Zernio: solo con datos simulados.</li>
<li>Carga y rendimiento en el VPS (no contratado).</li>
<li>Portal de propietarios e IA (Fase 3).</li>
</ul></div>
</div>
</section>

<section id="estrategia">
<h2>2. Estrategia y ambiente</h2>
<table>
<thead><tr><th>Nivel</th><th>Qué cubre</th><th>Cómo se corre</th></tr></thead>
<tbody>
<tr><td>Unitarias</td><td>Reglas puras: teléfonos, tokens de marca, permisos, importación, imágenes, búsqueda.</td><td><code>pnpm test</code></td></tr>
<tr><td>Integración</td><td>API completa contra una base real que se vacía y recrea en cada corrida (<code>inmora_test</code>), incluida la matriz de permisos de todas las rutas.</td><td><code>pnpm test:integracion</code></td></tr>
<tr><td>Estáticas</td><td>Tipos y reglas de arquitectura (la interfaz no importa la base).</td><td><code>pnpm typecheck</code> · <code>pnpm lint</code></td></tr>
<tr><td>Manual en el navegador</td><td>Recorridos completos por rol, en escritorio (1280 px) y celular (375 px), con teclado y sin errores en la consola.</td><td><code>pnpm dev</code> + <code>pnpm worker</code> en <code>http://localhost:3010</code></td></tr>
</tbody>
</table>
<div class="dos" style="margin-top:20px">
<div class="panel"><h3>Ambiente</h3><ul>
<li>PC de desarrollo con Windows 11, Node 24, MySQL local, sin Docker.</li>
<li>Bases: <code>inmora_dev</code> para pruebas manuales, <code>inmora_test</code> para las automáticas.</li>
<li>Correos: sin SMTP quedan como <code>.eml</code> en <code>uploads/correos-locales</code>.</li>
<li>Usar <code>localhost</code>, no <code>127.0.0.1</code> (ver D-07).</li>
</ul></div>
<div class="panel"><h3>Usuarios y datos</h3><ul>
<li>Un usuario por rol: Administrador, Gerencia, Agente (dos, para probar alcance), Tasador y Administración.</li>
<li>Los datos de prueba se crean con nombres que empiezan con "Prueba" y se borran al terminar cada sesión.</li>
<li>Nunca datos reales de clientes en la PC.</li>
</ul></div>
</div>
</section>

<section id="criterios">
<h2>3. Criterios y severidades</h2>
<div class="dos">
<div class="panel"><h3>Para pasar al piloto</h3><ul>
<li>Todas las pruebas automáticas en verde, sin errores de tipos ni de lint.</li>
<li>Todos los casos de prioridad Alta aprobados en el navegador.</li>
<li>Ningún defecto Crítico ni Alto abierto.</li>
<li>Los Medios abiertos, con fecha y responsable.</li>
</ul></div>
<div class="panel"><h3>Severidad de un defecto</h3><ul>
<li><span class="sev">Crítica:</span> pérdida o fuga de datos, acceso indebido, el sistema no arranca.</li>
<li><span class="sev">Alta:</span> un recorrido principal no se puede completar.</li>
<li><span class="sev">Media:</span> funciona con un rodeo o se ve mal en un dispositivo.</li>
<li><span class="sev">Baja:</span> texto, detalle visual o mejora menor.</li>
</ul></div>
</div>
</section>

<section id="estado">
<h2>4. Estado general <small>al ${FECHA}</small></h2>
<div class="kpis">
<div class="kpi"><b>${todos.length}</b><span>casos en el plan</span></div>
<div class="kpi cian"><b>${cuenta('ok')}</b><span>aprobados de ${vigentes} vigentes</span></div>
<div class="kpi"><b>${cuenta('pendiente')}</b><span>por ejecutar en el navegador</span></div>
<div class="kpi cian"><b>${DEFECTOS.filter((d) => d.estado === 'Abierto').length}</b><span>defectos abiertos de ${DEFECTOS.length}</span></div>
</div>
<table>
<thead><tr><th>Código</th><th>Módulo</th><th>Etapa</th><th>Casos</th><th>Aprobados</th></tr></thead>
<tbody>${MODULOS.map(filaModulo).join('')}</tbody>
</table>
<p class="archivos" style="margin-top:10px">"Aprobado" en un caso automatizado + manual significa que pasó la prueba automática y, si dice la nota, también el recorrido en el navegador. Los marcados "Por ejecutar" tienen la parte automática en verde y falta el recorrido manual.</p>
</section>

${MODULOS.map(seccionModulo).join('\n')}

<section id="defectos" class="modulo">
<h2>${MODULOS.length + 5}. Registro de defectos</h2>
<table>
<thead><tr><th>ID</th><th>Caso</th><th>Descripción</th><th>Severidad</th><th>Estado</th></tr></thead>
<tbody>${DEFECTOS.map((d) => `<tr><td>${d.id}</td><td>${d.caso}</td><td>${esc(d.descripcion)}</td><td>${d.severidad}</td><td><span class="chip ${d.estado === 'Corregido' ? 'ok' : 'pend'}">${d.estado}</span></td></tr>`).join('')}</tbody>
</table>
</section>

<footer class="pie"><span>VectixIA Inmora · Plan de prueba v${VERSION}</span><span>Generado con <code>node pruebas/plan-de-prueba.ts</code></span></footer>
</main>
</body>
</html>
`;

writeFileSync(join(AQUI, 'plan-de-prueba.html'), html);
console.log(`pruebas/plan-de-prueba.html: ${todos.length} casos, ${cuenta('ok')} aprobados, ${DEFECTOS.length} defectos.`);
