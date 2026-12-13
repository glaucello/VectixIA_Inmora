# VectixIA Inmora

*Tu inmobiliaria, conectada y en control.*

Plataforma White-Label para inmobiliarias argentinas: portal público con mapa, CRM con embudos de Demanda y Captación, inventario, portal de propietarios, operaciones y comisiones, facturación ARCA y administración de alquileres, con la marca de cada inmobiliaria. Una instalación y una base MySQL por cliente.

## Estado

- **Fase 0 (definición): terminada** el 06/12/2026. Bocetos aprobados en [fase0/pantallas](fase0/pantallas/README.md).
- **Fase 1 (fundaciones): terminada**, salvo la demo en el VPS (todavía no contratado). Inicio de sesión con verificación en dos pasos, roles y permisos en tablas, marca, cola de trabajos y correos, cuentas del portal, Docker y respaldos cifrados.
- **Fase 2 (inventario y portal): en curso.** Bloque 1 hecho: maestros (tipos de propiedad, características, motivos), ubicaciones oficiales de Georef y dólar MEP automático. Bloque 2 hecho: inventario (listado con filtros según el alcance de cada rol, alta, ficha editable, venta y alquiler a la vez, ciclo de estados con historial, historial de precios y ubicación pública aproximada). Bloque 3 hecho: importación de cartera desde Excel (.xlsx) o CSV con la plantilla propia (se descarga en la pantalla), revisión fila por fila con errores y advertencias (tipos, ubicaciones y captadores desconocidos, direcciones repetidas) y confirmación en un segundo paso; lee los archivos sin librerías externas. Bloque 4 hecho: fotos y planos en la ficha (WebP en 3 tamaños con sharp, sin GPS ni datos de la cámara, marca de agua de la identidad de marca, portada, orden y texto alternativo; el portal solo sirve fotos de propiedades publicadas) y control de llaves (llaveros por propiedad, retiro con responsable y devolución prevista, entrega al propietario, extravío, historial, tablero de llaves afuera y aviso único del worker cuando una llave no vuelve a tiempo). Bloque 5 hecho: portal público en la raíz del sitio (inicio, `/buscar` con filtros, lista y mapa sincronizados con clustering, ficha `/propiedad/p-0001-…` con galería, planos, video y 360° embebidos, área aproximada en el mapa, WhatsApp con el código prellenado, SEO con sitemap y robots, y vistas y clics anónimos) e ingreso con Google para las cuentas del portal. Bloque 6 hecho: CRM (consultas del portal, de la API de entrada y cargadas a mano → personas sin duplicar por correo o teléfono → oportunidades en los embudos de Demanda y Captación con tablero Kanban, asignación automática por captador, reglas o rotativa, ficha 360 con línea de tiempo, "qué busca", tareas, plazo de primera respuesta vigilado por el worker, avisos en la campana y panel con lo pendiente y el embudo de 30 días), formularios "Consultar" y "Pedir visita" en la ficha y la página `/tasar`. Bloque 7 hecho: agenda de visitas (`/agenda` semanal en escritorio y lista por día en el celular, sin superposiciones por agente, confirmación y recordatorio por correo con un enlace para que el interesado confirme o cancele sin cuenta, reprogramación, cancelación con motivo y devolución post-visita con interés 1 a 5 que avanza la etapa) y propiedades enviadas (selección de hasta 12 publicadas por correo, WhatsApp o enlace firmado que registra la apertura y lo que le interesa al interesado). Bloque 8 hecho: tasación (se agenda desde la oportunidad de captación y, si no hay propiedad, la crea en borrador con la dirección; `/tasaciones` con comparables de la cartera y externos, ajuste por comparable, cálculo por m² con mediana y cuartiles en vivo, valores corregibles, conclusiones e informe PDF versionado con la marca, generado con pdfkit; la oportunidad avanza a "Tasación agendada" y "Tasada", y las tasaciones aparecen en la agenda). Bloque 9 hecho: app del agente (el panel instalable en el celular con la marca; `/hoy` con las visitas y tasaciones del día, cómo llegar, WhatsApp, fotos con la cámara, llaves y devolución al salir; ficha de solo lectura para la calle; barra inferior de 5 con "Más"). El panel del equipo entra por `/login` y sigue en `/panel`. Las secciones que faltan muestran "En construcción".

## Arrancar en la PC

1. Bases locales (una sola vez, en PowerShell): `powershell -ExecutionPolicy Bypass -File scripts\crear-bases-locales.ps1`. Crea `inmora_dev`, `inmora_test` y el usuario `inmora_app`, y guarda la conexión en `.env.local`.
2. `pnpm install`
3. `pnpm preparar-env`: completa `.env.local` con la dirección local (puerto 3010) y secretos nuevos. No muestra valores.
4. `pnpm migrate`: aplica las migraciones de `db/migraciones` en `inmora_dev`.
5. `pnpm crear-admin`: primer usuario con el rol de administrador (pide la contraseña en la terminal).
6. `pnpm dev` y entrar a http://localhost:3010. En el primer ingreso se configura la verificación en dos pasos.

Pruebas: `pnpm test` (unitarias), `pnpm test:integracion` (usa `inmora_test`, la vacía y la recrea), `pnpm typecheck`, `pnpm lint`.

Plan de prueba: [pruebas/plan-de-prueba.html](pruebas/plan-de-prueba.html), con la marca VectixIA (abre solo, sin conexión; se imprime a PDF). Casos por módulo, estado y registro de defectos. Los casos están en `pruebas/plan-de-prueba.ts`; después de editarlos: `node pruebas/plan-de-prueba.ts`.

Informes de tasación: se guardan en `uploads/documentos/tasaciones` (una versión por cada vez que se genera) y se descargan solo con sesión y permiso de tasaciones. El dólar para convertir comparables en otra moneda es el MEP del día, salvo que el tasador cargue otro.

Correos y cola: `pnpm worker` procesa la cola de trabajos. Sin SMTP configurado, en la PC cada correo queda como archivo `.eml` en `uploads/correos-locales`.

Ubicaciones: `pnpm migrate` carga además provincias, partidos y localidades de Georef (datos oficiales, en `db/datos/georef.json`; en CABA, los barrios). Para refrescar el archivo con los datos vigentes: `pnpm georef:actualizar` y volver a migrar (solo agrega lo que falte).

Dólar MEP: el worker lo actualiza en días hábiles después de las 18:30 (hora argentina) desde DolarAPI; si falla, ArgentinaDatos y después CriptoYa. La primera vez carga el histórico desde 2018. Si fallan las tres, rige la última cotización y avisa a quien edita los maestros. Corrección manual en **Maestros y dólar › Dólar MEP**.

App del agente: es el mismo panel, instalable. En el teléfono, entrar al panel e instalar desde el aviso de **Mi día** (Android) o con Compartir › "Agregar a inicio" (iPhone). Nombre, ícono y colores salen de la marca (`/api/v1/app/manifiesto`). Para instalarla en un teléfono el sitio tiene que estar en HTTPS; en la PC se puede probar con Chrome en `localhost`. No funciona sin conexión: el service worker (`/sw.js`) solo muestra la pantalla "Sin conexión" y no guarda datos en el equipo. No envía notificaciones al teléfono.

Portal público: es la raíz del sitio (`/`, `/buscar`, `/propiedad/…`). Muestra las propiedades activas, reservadas o en negociación que tengan alguna operación publicada, nunca la dirección exacta. El teléfono, el WhatsApp (en formato E.164, p. ej. `+5492215550000`) y el correo del pie salen de `configuracion_inmobiliaria` (todavía sin pantalla).

Ficha en PDF: "Ver la ficha en PDF" en el portal y "Ficha en PDF" en el panel, solo para propiedades publicadas. Sale con la marca, hasta 7 fotos y 2 planos, y un QR a la ficha (usa `APP_URL`). Se arma al pedirla y queda un rato en memoria. En el pie van el contacto y el corredor principal con su matrícula.

Datos de la inmobiliaria (`/inmobiliaria`, permiso `configuracion.editar`; con `configuracion.ver` solo se ven): WhatsApp, teléfono, correo, domicilio, razón social, CUIT, texto legal y corredores matriculados. Se guardan en `configuracion_inmobiliaria` y `matriculados`, y salen en el portal, la ficha en PDF y el informe de tasación.

Claves opcionales del portal, en `.env.local` (sin ellas el portal funciona igual):

- `MAPTILER_KEY`: clave de MapTiler para el mapa de resultados y de la ficha. Conviene restringirla por dominio en MapTiler. Sin clave no se muestra el mapa. El worker del mapa se sirve desde el propio sitio: `pnpm dev`, `pnpm start` y `pnpm build` lo copian a `public/vendor/`.
- `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`: "Continuar con Google" en el ingreso y el registro del portal. En Google Cloud, la URI de redirección autorizada es `APP_URL` + `/api/v1/portal/google/vuelta`. Sin las dos, el botón no aparece.

## Respaldos

Respaldo cifrado (AES-256-GCM) de la base completa y de los archivos subidos, en un solo archivo `.inmrsp`. Cada respaldo se verifica apenas se escribe.

1. `pnpm respaldo:clave` (una sola vez): agrega `RESPALDO_CLAVE` a `.env.local` sin mostrarla. **Guardá una copia fuera de la PC** (gestor de contraseñas): sin esa clave ningún respaldo se puede abrir.
2. `pnpm respaldar`: deja `inmora-<base>-<fecha UTC>.inmrsp` en `RESPALDO_DIR` (por defecto `./respaldos`) y conserva los últimos `RESPALDO_CONSERVAR` (14). Para tener la copia fuera de la PC, `RESPALDO_DIR` puede ser la carpeta que sincroniza Google Drive.
3. `pnpm restaurar <archivo>`: solo verifica (clave, integridad y hash de cada parte). Para cargarlo: `--base NOMBRE` (base existente; nunca se usa la de la app por omisión), `--archivos CARPETA` y `--reemplazar` si el destino ya tiene datos.

Usa `mysqldump` y `mysql` de la instalación de MySQL (o la carpeta de `MYSQL_BIN_DIR`). Los correos guardados en `uploads/correos-locales` no se respaldan.

**Respaldo diario en la PC:** `powershell -ExecutionPolicy Bypass -File scripts\programar-respaldo.ps1` crea la tarea "VectixIA Inmora - respaldo diario" en el Programador de tareas (03:00; otra hora con `-Hora 13:30`; quitarla con `-Quitar`). Corre con tu usuario y la sesión iniciada; si la PC estaba apagada, corre apenas se pueda. Registro en `respaldos/respaldo-pc.log`.

**Respaldo diario en Docker:** lo hace el contenedor `respaldo` (ver abajo).

## Docker

Una instalación completa (MySQL 8.4, app, worker y respaldo diario) con la misma imagen para todas las inmobiliarias; cambia solo `.env.docker`. Requiere Docker Desktop (Windows) o Docker Engine con Compose (VPS).

1. `pnpm preparar-docker` (o `pnpm preparar-docker https://dominio.com` en el servidor): crea `.env.docker` con secretos nuevos. Nunca se sube al repo ni se regenera: si se pierde, las sesiones y los segundos factores dejan de servir.
2. `docker compose up -d --build`: construye la imagen y levanta todo. La app aplica las migraciones al arrancar (con bloqueo) y el worker arranca cuando la app ya responde.
3. `docker compose exec app node dist/crear-admin.mjs`: primer administrador.
4. Entrar a http://localhost:3000 (otro puerto: `PUERTO=3050 docker compose up -d` y `APP_URL` acorde en `.env.docker`).

Respaldos: el contenedor `respaldo` hace uno por día a `RESPALDO_HORA` (03:00, hora argentina) en la carpeta `RESPALDO_CARPETA` de la máquina (por defecto `./respaldos`), con la `RESPALDO_CLAVE` de `.env.docker` (guardá una copia fuera del servidor). En el momento: `docker compose exec respaldo node dist/respaldar.mjs`. Verificar o restaurar: `docker compose exec respaldo node dist/restaurar.mjs /respaldos/<archivo> [--base NOMBRE] [--archivos /app/uploads] [--reemplazar]`.

| Qué | Cómo |
|---|---|
| Estado y registros | `docker compose ps`, `docker compose logs -f app worker respaldo` |
| Actualizar | `git pull` y `docker compose up -d --build` |
| Datos | Volúmenes `inmora_mysql` (base) e `inmora_uploads` (logos y archivos). `docker compose down` los conserva; `down -v` los borra |

La base no publica puertos y vive en una red interna de Docker sin salida a internet; la app solo escucha en 127.0.0.1 (en el VPS entra por Caddy con HTTPS). En producción sin SMTP los correos no se mandan: quedan con error en `correos_enviados`.

CRM y API de entrada: las consultas llegan del portal (ficha y `/tasar`, con campo trampa contra robots y un máximo de 5 por hora por conexión), de la API de entrada o cargadas a mano. **Asignación y plazos** (permiso `crm.reglas`) define las reglas y el plazo de primera respuesta (60 minutos por defecto); el worker revisa el plazo cada minuto, crea una tarea, avisa y, si se configura, reasigna. **Integraciones** (permiso `integraciones.gestionar`) crea los tokens para n8n o Zernio: el token se muestra una sola vez y en la base queda solo su hash. Uso:

- `POST /api/v1/entrada/consultas`: consulta nueva (crea o reusa persona y oportunidad, asigna y avisa). Responde 201 si la oportunidad es nueva y 200 si se sumó a una abierta.
- `POST /api/v1/entrada/interacciones`: mensaje en la línea de tiempo de una persona existente (404 si no hay nadie con ese correo o teléfono). Un mensaje saliente cuenta como primera respuesta.
- Cabeceras: `Authorization: Bearer inm_…` y, para reintentos seguros, `Idempotency-Key` (la misma clave devuelve la misma respuesta sin duplicar). Hasta 60 pedidos por minuto por token. `externo_id` evita duplicar el mismo mensaje.
- Probada con datos simulados; todavía no se conectó a un WhatsApp real.

Agenda y enviadas: la duración de la visita (45 minutos), las horas del recordatorio (24) y los días que dura el enlace de una selección (30) están en `parametros`. El worker manda el recordatorio una sola vez por visita y solo si se agendó con más de 3 horas de anticipación; sin `pnpm worker` corriendo no sale. El enlace de la visita se deriva de la visita, así que el recordatorio repite el del primer correo; al reprogramar cambia y el viejo deja de funcionar. El enlace de una selección se muestra una sola vez. Los enlaces de los correos usan `APP_URL`: en la PC conviene `http://localhost:3010` (con `127.0.0.1` el modo desarrollo no hidrata la página).

## Contenido

| Ruta | Qué es |
|---|---|
| [PLAN.md](PLAN.md) | Plan detallado: objeciones y decisiones, stack, módulos, modelo de datos, fases y riesgos (fuente del Word) |
| `VectixIA_Inmora_Plan_Detallado_v1.2.docx` | Plan en Word, versión vigente (v1.0 y v1.1 se conservan como historial) |
| `Alcance_Funcional_Plataforma_Inmobiliaria-v2.docx` | Alcance funcional v1.3, vigente |
| `versiones_anteriores/` | Alcance v1.1 original, Alcance v1.2 y el Plan de Desarrollo original |
| [db/](db/README.md) | Migraciones MySQL 8 (14 archivos, 130 tablas), pruebas del DDL y script de validación |
| `src/` | Aplicación Next.js: `app` (pantallas y API), `server` (servicios, repositorios, seguridad), `dominio` (reglas puras: permisos, tokens de marca, tema) |
| `tests/` | Pruebas unitarias y de integración (Vitest) |
| `scripts/` | Migraciones, alta del primer administrador, worker de la cola, `.env.local`, `.env.docker` y bases locales |
| `Dockerfile`, `docker-compose.yml` | Imagen de la app y una instalación completa con Docker Compose |
| `fase0/` | Entregables de la Fase 0: bocetos, tokens de marca, investigación y prueba de IA |

## Stack

Tomado del CRM VectixIA v3:

- Next.js 16 (App Router), React 19 y TypeScript.
- MySQL 8 con SQL propio en repositorios `server-only`, y Zod.
- Sesión con cookies `httpOnly` y MFA.
- Integraciones: n8n, Zernio (WhatsApp), ARCA y Mercado Pago.
- Despliegue: Docker Compose en Hostinger VPS.
- Gestor de paquetes: **solo pnpm**.
