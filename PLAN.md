# VectixIA Inmora · Plan detallado

*Tu inmobiliaria, conectada y en control.*

> Gestioná propiedades, consultas, propietarios y operaciones desde una sola plataforma. VectixIA Inmora reúne las herramientas de tu inmobiliaria en un entorno simple y personalizado con tu marca.

Eslóganes alternativos: "Todo tu negocio inmobiliario, en un solo lugar." · "Más organización para cada propiedad y cada oportunidad." · "La gestión inmobiliaria, más simple." · "La plataforma integral para inmobiliarias."

Estado al 06/12/2026. **Fase 0 terminada:** DDL completo (12 migraciones, 130 tablas) validado en MySQL 8 (`db`, antes `fase0/db`); sistema de tokens de marca con pruebas de contraste (`fase0/marca`); investigación de dólar MEP, portales, competencia, marca y dominios (`fase0/investigacion`); **bocetos de 11 pantallas aprobados** por el usuario (`fase0/pantallas`); prueba de IA Gemini vs Claude (`fase0/ia`). Todavía no hay código de la aplicación. Este documento revisa el *Alcance Funcional* (hoy v1.3, ya corregido con las decisiones) y el *Plan de Desarrollo Integral*, toma stack y piezas del **CRM VectixIA v3** (`D:\Agencia_IA\CRM\VectixIA_CRM_v3`), deja asentadas las objeciones y propone el plan completo. Las decisiones tomadas y lo que queda abierto están en la sección 9.

Convención: **[Alcance]** = está en los documentos fuente. **[Propuesta]** = sumado en esta revisión. **[Aprobado]** = decidido el 05/12/2026. **[Reuso]** = sale del CRM v3 casi tal cual.

---

## 1. Resumen

- Producto White-Label para inmobiliarias argentinas: portal público tipo Zonaprop/Argenprop, autogestión de propietarios, inventario, CRM, operaciones y comisiones, con la marca de cada inmobiliaria.
- **Una instalación y una base MySQL por inmobiliaria** (decisión del Plan de Desarrollo). Código único, despliegues separados. Es el mismo modelo del CRM v3 ("una empresa por instalación, sin multitenant").
- **Stack y base técnica del CRM v3**: Next.js 16 + React 19 + TypeScript, Route Handlers en `/api/v1`, MySQL 8 con SQL propio en repositorios `server-only`, Zod, sesión con cookies `httpOnly` + MFA, auditoría, n8n por webhooks, Zernio para WhatsApp, ARCA y Mercado Pago. Aproximadamente **40 % del backend ya existe** y se reutiliza.
- **Branding de todo el sistema**: la configuración de Manual de Marca del CRM VectixIA se amplía para dar el look & feel de la inmobiliaria a portal, backoffice, CRM, correos y PDF (O-14).
- **Modelo comercial**: implementación + abono mensual; VectixIA aloja todo, con opción de instalar en el hosting del cliente o en una PC local (P-2).
- **MVP operativo** (O-16): importación de cartera, control de llaves, tasación con ACM, PWA del agente, propiedades enviadas y SLA de primera respuesta entran en la Fase 2, junto al portal y el CRM.
- Tablas y columnas **en español**, `snake_case`, en plural, como en el CRM (sección 6).
- **Hosting aprobado: Hostinger VPS con Docker**, no Hostinger Web. Con una instalación por cliente, el límite de 5 apps Node.js del plan Unlimited y la falta de procesos en segundo plano no alcanzan (objeción O-1).

---

## 2. Objeciones y observaciones a los documentos

Ordenadas por impacto. Cada una dice qué se propuso y, cuando corresponde, la decisión tomada.

### O-1 · La arquitectura "una instalación por cliente" no entra en el hosting actual
El CRM corre en Hostinger Web Unlimited: hasta 5 sitios Node.js, sin Docker, sin procesos en segundo plano, solicitudes cortadas a los 120 s, sin WebSockets. Con una instalación por inmobiliaria, a partir del cliente 3 o 4 ya no entran (la web y el CRM de VectixIA ocupan lugares). Además el plan pide colas para miniaturas, PDFs, alertas, matching y feeds.
**Decisión (aprobada por el usuario, 05/12/2026):** un **Hostinger VPS** (KVM, 8 GB para empezar; proveedor confirmado por el usuario el 05/12/2026) con Docker Compose: Caddy (HTTPS automático por dominio), un contenedor Next.js por inmobiliaria (misma imagen, distinto `.env`), un contenedor *worker* por inmobiliaria para la cola, un MySQL 8 con **una base y un usuario por cliente**, y n8n. Es exactamente el "Plan B" que dejó escrito el PLAN.md del CRM. Estimado: 10 a 15 inmobiliarias chicas por VPS de 8 GB; se mide en el piloto.

### O-2 · Los dos documentos se contradicen en multi-tenant
El Alcance (punto 6.1) preguntaba por un SaaS multi-tenant con `tenant_id`; el Plan resuelve instalación y base separadas. **Decidido por el usuario (05/12/2026): una instalación por cliente.** El Alcance ya se corrigió (v1.2). Ventajas: aislamiento fuerte, argumento de venta, reuso directo del CRM. Consecuencia aceptada: **no se comparten propiedades entre inmobiliarias clientes** (no hay "red de colegas" interna).

### O-3 · El MVP es demasiado grande y pone primero lo que menos se usa
La Fase 1 del Alcance original incluía portal con mapa, autogestión de propietarios con wizard, CRM, agenda y marca. En la práctica la mayoría de las captaciones las carga el agente, no el dueño.
**Decisión (aprobada por el usuario, 05/12/2026; aplicada en el Alcance v1.2 y v1.3):** MVP = marca + inventario de backoffice + portal público con mapa + consultas → CRM + agenda, más las piezas operativas de O-16 (importación, llaves, tasación con ACM, PWA del agente, propiedades enviadas, SLA de primera respuesta). El **portal de propietarios pasa a la Fase 3 de este plan** (Fase 2 del Alcance) (junto con su tablero de métricas, que de todos modos necesita datos acumulados). Se gana 3 a 4 semanas y el piloto sale antes.

### O-4 · Falta el embudo de captación
El Kanban del Alcance es solo de demanda (comprador/inquilino). Una inmobiliaria vive de captar: *Contacto de propietario → Tasación agendada → Tasada → Autorización firmada → Publicada*.
**Decisión (aprobada 05/12/2026; en el Alcance v1.2):** embudos configurables (`embudos` + `etapas_embudo`), con dos de fábrica: **Demanda** y **Captación**. El CRM v3 tiene etapas fijas en `ENUM`; acá pasan a tabla.

### O-5 · Persona única con varios roles
Un mismo contacto puede ser propietario de un departamento, comprador de otro e inquilino. Si "lead", "cliente" y "propietario" son tablas separadas (como en el CRM v3: `leads` → `clientes`), se duplican personas.
**Propuesta:** tabla `personas` única (deduplicada por email y teléfono E.164, con `libphonenumber-js` que ya usa el CRM), y los roles salen de sus relaciones: titular de propiedades, oportunidades, contratos. Las **cuentas del portal** (buscador/propietario con usuario y contraseña) son otra tabla, vinculada a `personas`, separada de los `usuarios` internos.

### O-6 · Una propiedad puede ofrecerse en venta y alquiler a la vez
Es habitual. El Alcance tiene un solo precio. **Propuesta:** `propiedad_operaciones` (venta / alquiler / alquiler temporario, cada una con precio, moneda y estado de publicación propio).

### O-7 · Alquileres: definir ahora aunque se construya después
En Argentina la administración de alquileres (cobranza mensual, ajustes por índice, liquidación al propietario) es el ingreso recurrente más estable de muchas inmobiliarias, y es lo que más las ata a un sistema. Desde el DNU 70/2023 los ajustes se pactan libremente (IPC, ICL, Casa Propia u otro), así que el motor debe ser configurable.
**Decisión (aprobada 05/12/2026; en el Alcance v1.2):** entra en el producto; no entra en el MVP, pero **el modelo de datos lo contempla desde el día 1** (contratos, partes, garantías) y el módulo se construye en la Fase 6, con tablas definidas en la sección 6.10. Es la pregunta P-3.

### O-8 · Alquiler temporario y emprendimientos están nombrados pero no definidos
- **Temporario** real necesita calendario de disponibilidad, tarifa por noche/temporada y reservas: es otro producto. **Propuesta:** en esta versión solo se publica y se consulta; sin reservas online.
- **Emprendimientos** necesitan unidades, tipologías, avance de obra y planes de pago. **Propuesta:** `emprendimientos` como padre y las unidades como `propiedades` vinculadas; la ficha muestra la grilla de unidades disponibles.

### O-9 · Métricas del propietario y termómetro necesitan datos desde el MVP
Si recién en la Fase 3 se empiezan a registrar vistas, favoritos y consultas, el tablero del dueño y el termómetro arrancan vacíos.
**Propuesta:** desde el MVP se registran eventos (`eventos_portal`) y un cron los consolida por día (`propiedad_estadisticas_diarias`). Pantallas en la Fase 3, datos desde el día 1. Filtrar bots.

### O-10 · "Tiempo real"
Las métricas del propietario no necesitan tiempo real: consolidado cada hora o diario alcanza y simplifica. La agenda y el Kanban sí se actualizan al instante para quien está mirando (sin WebSockets; refresco al volver a la pestaña y cada N segundos).

### O-11 · Comisión "Devengada (operación cerrada/cobrada)" es ambigua
Cerrada y cobrada no son lo mismo (los honorarios pueden cobrarse en partes, o no cobrarse). **Decisión (05/12/2026; en el Alcance v1.2):** por defecto devenga al cobrar, parametrizable por instalación (`al_cobrar` / `al_cerrar`). *Proyectada* (reserva) → *Devengada* (honorarios **cobrados**, en proporción a lo cobrado) → *Aprobada* → *Pagada*. Más *Anulada* si se cae la operación. Regla versionada y congelada en cada comisión (lo dice bien el Plan). Se valida con 5 a 10 casos reales (pregunta P-4).

### O-12 · Feeds a Zonaprop, Argenprop y Mercado Libre
Mercado Libre tiene API pública de publicaciones. Zonaprop y Argenprop trabajan con integradores y acuerdos comerciales; la estructura del feed no es pública y puede tener costo. **Decisión (05/12/2026; en el Alcance v1.2): fuera del alcance del MVP.** El modelo guarda todo lo que piden (normalizado), y antes de la Fase 5 se averigua el canal real para cada portal. No se promete el conector hasta tener acceso probado (regla del CRM: "no se afirma que una integración funciona sin haberla probado").

### O-13 · WhatsApp ya está resuelto en el CRM v3
El CRM recibe WhatsApp e Instagram por **Zernio** (decisión D5 del CRM). Se reutiliza: los mensajes entrantes van a la ficha 360 del contacto desde el MVP. El botón `wa.me` con mensaje prellenado y código de propiedad está en el MVP. Las **alertas salientes** por WhatsApp necesitan plantillas aprobadas por Meta y tienen costo por conversación: Fase 5.

### O-14 · Marca: el motor del CRM es solo para PDFs — **decisión: branding de todo el sistema**
`identidad_marca` del CRM v3 cubre dos colores, fuentes OFL de una lista, tres plantillas y logos, y se usa **solo para documentos** (cotizaciones, facturas, correos).
**Decisión (usuario, 05/12/2026):** se toma la **configuración de Manual de Marca del CRM VectixIA** (pantalla *Identidad de marca*, vista previa, logos, catálogo de fuentes, control de contraste) y se amplía para que gobierne el **look & feel de todo el sistema**, no solo los documentos:

| Superficie | Qué toma de la marca |
| --- | --- |
| Portal público | Colores, fuentes, bordes, cabecera y banner de portada, logo, favicon, pie con datos legales y matrícula, imagen para redes (OG) |
| Portal de propietarios y Mi cuenta | Mismo tema que el portal |
| Backoffice y CRM (equipo interno) | Barra lateral, botones, tableros Kanban, gráficos y pantalla de ingreso con los colores, fuentes y logo de la inmobiliaria |
| App del agente (PWA) | Nombre, íconos y color de tema del manifiesto |
| Correos | Encabezado, colores, fuentes web seguras y pie legal [Reuso] |
| PDF | Fichas, dossiers, tasaciones, reservas, liquidaciones, facturas [Reuso ampliado] |
| Fotos | Marca de agua con el logo (posición y opacidad) |
| Mapa | Color de pines y clústeres |

Cómo se implementa:
- **Varios manuales de marca (06/12/2026)**: en Configuración se pueden cargar varios manuales (`manuales_marca`) y se **aplica uno**. Cada manual tiene sus versiones; aplicar otro manual cambia el look & feel de todo el sistema y queda en auditoría.
- **Tokens de diseño**: la versión publicada del manual aplicado (`identidad_marca`) genera variables CSS (`--marca-primario`, `--marca-secundario`, `--marca-fondo`, `--marca-texto`, `--marca-radio`, `--marca-fuente-titulos`, `--marca-fuente-texto` y tonos derivados para hover, fondos suaves y bordes). Se inyectan en el servidor en el layout raíz: no hay parpadeo de colores al cargar.
- **Ningún componente usa colores o fuentes fijos**: todo consume los tokens. Una regla de ESLint y una prueba visual (Playwright con dos marcas distintas) lo verifican.
- **Estados** (activo, vencido, rechazado…): como en el CRM, se distinguen por **forma e ícono** además del color, así funcionan con cualquier paleta.
- **Tema por defecto = Manual de Marca de VectixIA** (`#142B4A`, `#16B8D4`, `#F1F5F9`, `#334155`, Sora + Inter). Es el tema de la instalación demo, el inicial de cada cliente nuevo y el de respaldo si una marca se publica incompleta.
- **Borrador y publicada**, con vista previa en vivo del portal, del backoffice y de un PDF de ejemplo antes de publicar, e historial para volver atrás.
- La marca de VectixIA Inmora queda solo como "Desarrollado por VectixIA Inmora" discreto en el pie (configurable).

**Fuentes:** se mantiene la regla del CRM: catálogo curado de fuentes OFL **autoalojadas** (hoy Inter, Sora, Roboto, Montserrat, Lato, Open Sans; se amplía a ~20). **No se suben fuentes propias** (evita problemas de licencia y PDF rotos); si un cliente necesita otra fuente libre, VectixIA la suma al catálogo.
**Contraste:** se valida AA (4,5:1) al guardar; si el color no da, se usa para fondos/acentos y el texto toma automáticamente blanco o el color de texto. Mismo criterio que el CRM con el cian.

### O-15 · Privacidad que falta — **aprobado (05/12/2026; en el Alcance v1.2)**
- Las fotos que sube un propietario desde el celular traen **GPS en el EXIF**: se borra siempre al procesarlas.
- Ubicación pública **aproximada por defecto** (punto desplazado dentro de un radio), exacta solo si se elige.
- Ley 25.326: casilla de consentimiento en cada formulario, política de privacidad por instalación, baja de alertas en un clic, registro de la base ante la AAIP (lo hace cada inmobiliaria; el sistema la ayuda con los textos). Revisión por abogado antes del piloto.
- Matrícula del corredor responsable visible en el portal y en cada documento (obligatoria en publicidad según la jurisdicción).

### O-16 · Faltan piezas operativas que piden las inmobiliarias — **aprobado: todas entran en el MVP (en el Alcance v1.3)**
**Decisión (05/12/2026):** las seis piezas van en la etapa más temprana posible, la **Fase 2 de este plan (MVP comercial; Fase 1 del Alcance)**. No pueden ir antes porque dependen del inventario y del CRM, que se construyen en esa fase. Las tablas ya están en el DDL de la Fase 0. La importación es lo primero que se construye en la Fase 2. Orden por prioridad:
- **Importación** de cartera desde Excel/CSV (y desde el sistema que use hoy el piloto). P0: sin esto no arranca nadie.
- **Control de llaves**: quién tiene la llave de cada propiedad y desde cuándo. P1, barato y muy valorado.
- **Tasación con ACM** (análisis comparativo de mercado): comparables de la propia cartera y externos cargados a mano, informe PDF. P1.
- **App para el agente en la calle** (PWA instalable): agenda del día, ficha de la propiedad, fotos desde el celular, feedback de la visita al salir. P1.
- **Propiedades enviadas** a un interesado (selección con link de vista) y registro de su reacción. P1.
- **Tareas y SLA** de primera respuesta al lead. P1.

Cómo se acota cada una para que entre en el MVP:
- **Importación:** plantilla CSV/Excel propia con validación previa y errores por fila; importadores de otros sistemas cuando un cliente los use.
- **Llaves:** llavero por propiedad, retiro y devolución con responsable y fecha, aviso si una llave no vuelve en el plazo configurado.
- **Tasación con ACM:** comparables de la propia cartera (por zona, tipo y superficie) y externos cargados a mano, valores mínimo/sugerido/máximo, informe PDF con la marca. Alimenta la etapa *Tasada* del embudo de Captación.
- **PWA del agente:** instalable, agenda del día, ficha de la propiedad, fotos desde el celular (con borrado de GPS), devolución de la visita al salir. Sin modo sin conexión en el MVP.
- **Propiedades enviadas:** selección con link de vista firmado, registro de apertura y de la reacción (me interesa / no me interesa / quiero visitar).
- **SLA de primera respuesta:** plazo configurable (60 minutos por defecto); al vencer se crea una tarea, se avisa al agente y al gerente, y opcionalmente se reasigna.

### O-17 · Facturación de honorarios
El CRM v3 emite por ARCA solo **Factura C**, porque se pensó para VectixIA (Monotributo). **Decisión (05/12/2026; en el Alcance v1.2, módulo 5.C):** la plataforma factura según la condición de cada inmobiliaria.
- **Emisor configurable:** Responsable Inscripto, Monotributo o Exento; puntos de venta; certificado ARCA propio por instalación (cifrado, con aviso de vencimiento) [Reuso].
- **Comprobantes:** Factura, Nota de Débito y Nota de Crédito **A, B y C** (códigos ARCA 1/2/3, 6/7/8, 11/12/13); **M** (51/52/53) si ARCA lo dispone para el emisor; **FCE MiPyME** (201–213) prevista en el modelo y habilitable después.
- **Letra automática** por emisor y receptor; condición IVA del receptor obligatoria (ARCA la exige en `FECAESolicitar`), completada por padrón.
- **IVA por ítem** (21 %, 10,5 %, 27 %, 0 %, exento, no gravado), IVA discriminado en A, IVA contenido informado en B (Transparencia Fiscal al Consumidor), otros tributos (percepciones IIBB).
- **USD** con `FEParamGetCotizacion`.
- **Qué se factura:** honorarios por punta y comisión de administración de alquileres. El alquiler cobrado por cuenta del propietario va con recibo y liquidación, no con factura propia (a validar con contador).
- Mismos servicios WSAA + WSFEv1 + padrón que el CRM; cambia la lógica de armado del comprobante (alícuotas, letra, asociados en notas). Homologación por instalación antes de producción y validación del contador del piloto.

### O-18 · Competencia
En Argentina ya existen sistemas instalados (por ejemplo Tokko Broker, Xintel y otros; a verificar en Fase 0 qué ofrecen hoy y a qué precio). El diferencial creíble frente a ellos: marca propia completa (portal + documentos), aislamiento de datos por cliente, matching explicable, comisiones transparentes y WhatsApp/IA integrados. Conviene armar la tabla comparativa antes de fijar precio.

---

## 3. Stack tecnológico (tomado del CRM v3)

| Capa | Elección | Origen |
| --- | --- | --- |
| Lenguaje y framework | Next.js 16 (App Router), React 19, TypeScript estricto | [Reuso] |
| API | Route Handlers en `/api/v1`, Server Actions donde convenga; ruta → servicio → repositorio | [Reuso] |
| Base | MySQL 8, InnoDB, `utf8mb4`, ids `BIGINT UNSIGNED`, fechas UTC `DATETIME(3)`, dinero `DECIMAL(14,2)` + moneda | [Reuso] |
| Acceso a datos | `mysql2` con consultas preparadas, SQL solo en `src/server/repos` (`import 'server-only'`). Sin ORM | [Reuso] |
| Migraciones | SQL numerados + `schema_migrations` + `pnpm migrate`, solo hacia adelante | [Reuso] |
| Validación | Zod 4 en cada endpoint | [Reuso] |
| Autenticación interna | argon2id (`@node-rs/argon2`), JWT 15 min (`jose`) + refresh rotativo en MySQL, cookies `httpOnly` `SameSite=Strict`, **TOTP obligatorio** | [Reuso] |
| Autenticación del portal | Cuentas de buscador/propietario: correo + contraseña e "Ingresar con Google"; sin MFA obligatorio (P-9) | [Aprobado] |
| Permisos | RBAC granular (rol → permisos por acción) + alcance de datos (propios / sucursal / todos), validado en servidor | [Reuso ampliado] |
| Imágenes | `sharp`: WebP en 3 tamaños, portada, marca de agua, borrado de EXIF | [Propuesta] |
| Archivos | Disco persistente por instalación (`UPLOADS_DIR`), privados servidos por Route Handler con permiso; fotos públicas con caché de CDN (Cloudflare). R2 como opción si crece | [Reuso ampliado] |
| Mapas | MapLibre GL JS + teselas de MapTiler (clave por instalación; aprobado; el plan gratuito es solo para pruebas, el uso comercial requiere uno pago), Protomaps autoalojado como plan B; clustering con `supercluster`; dibujo de polígono/radio con `terra-draw` | [Propuesta] |
| Búsqueda geográfica | Columna `POINT SRID 4326` + `SPATIAL INDEX` en MySQL; `ST_Within` para polígono y `ST_Distance_Sphere` para radio. Sin Elastic: medir con 20.000 propiedades | [Propuesta] |
| Normalización geográfica | API **Georef** de datos.gob.ar (provincias, departamentos, localidades, calles) + barrios cargados por instalación. Pin siempre confirmado a mano en el mapa | [Propuesta] |
| Puntos de interés | OpenStreetMap (Overpass), calculados al publicar y guardados; no en cada visita | [Propuesta] |
| PDF | `pdfkit` con fuentes y marca de la instalación (ficha, dossier, reserva, liquidación, tasación) | [Reuso] |
| Correo | `nodemailer` + plantillas con la marca + `correos_enviados` | [Reuso] |
| Cola y tareas | Tabla `trabajos` en MySQL + contenedor *worker* por instalación (miniaturas, PDFs, correos, matching, feeds, consolidación de métricas). Cron del VPS para lo periódico | [Propuesta; reemplaza los cron de hPanel] |
| Integraciones | n8n (webhooks con cola y reintentos), tokens de API por integración, Zernio (WhatsApp/Instagram), ARCA, Mercado Pago, tipos de cambio | [Reuso] |
| SEO | Páginas públicas renderizadas en servidor con caché e invalidación por propiedad, URLs amigables (`/venta/departamento/palermo/3-amb-...-C1234`), `sitemap.xml`, schema.org, imágenes OG | [Propuesta] |
| Pruebas | Vitest (unidad + integración contra base de pruebas), Playwright en escritorio/tablet/teléfono, axe, autocannon, control del paquete del navegador | [Reuso] |
| Calidad | `tsc --noEmit`, ESLint, GitHub Actions, sin merge en rojo, cobertura ≥ 80 % en reglas de negocio | [Reuso] |
| Paquetes | **pnpm siempre; npm y npx prohibidos** (`solo-pnpm.js`, `engine-strict`) | [Reuso] |
| Infraestructura | Hostinger VPS + Docker Compose: Caddy, Next.js ×N, worker ×N, MySQL 8, n8n. Backups cifrados por base a Google Drive (como el CRM). El mismo paquete se puede instalar en el hosting del cliente o en una PC local (P-2) | [Aprobado] |
| IA | Desde la Fase 3: descripciones desde la ficha, resumen 360 del contacto, calificación de consultas, respuesta sugerida. Proveedor: **Claude** (P-10, decidido 06/12/2026) | [Aprobado] |

### 3.1 Qué se copia del CRM v3 y qué no

| Se reutiliza (adaptado) | No aplica |
| --- | --- |
| `scripts/` (solo-pnpm, migrate, generar-env, generar-secretos, restaurar, backup), `src/server/seguridad/*`, `db.ts`, `http.ts`, `proxy.ts` (CSP con nonce) | Proyectos, hitos, registro de horas |
| Login + MFA + sesiones + códigos de recuperación, usuarios y roles, auditoría | Cotizador y catálogo de servicios, listas de precios |
| Interacciones (línea de tiempo), Kanban (`Tablero`, `useMover`), reglas de asignación + rotativa | Servicios de interés, suscripciones y MRR |
| Webhooks + cola + tokens de API + entrada idempotente (n8n) | Etapas fijas en `ENUM` (pasan a tabla) |
| Identidad de marca + vista previa + correo con marca + PDF con marca | |
| ARCA, facturas, cobros, Mercado Pago (para honorarios, Fase 4) | |
| Tipos de cambio, `dinero.ts`, `telefono.ts`, reportes + Excel + programados | |
| Infraestructura de pruebas completa | |

**Cómo:** repositorio nuevo `VectixIA_Inmora` creado a partir de una copia limpia del código del CRM v3 (no un *worktree*: son productos distintos y van a divergir). Las migraciones arrancan de nuevo en `001`.

---

## 4. Roles y permisos

| Rol | Espacio | Alcance de datos |
| --- | --- | --- |
| Visitante | Portal | Solo lo publicado |
| Buscador | Portal + Mi cuenta | Sus favoritos, alertas, búsquedas y visitas |
| Propietario | Portal de propietarios | Solo sus propiedades; feedback de visitas sin datos del interesado |
| Agente | Backoffice | Sus leads, sus propiedades (captadas o asignadas), su agenda, sus comisiones |
| Tasador / captador | Backoffice | Cola de moderación y tasaciones; recomienda publicar |
| Gerente / martillero | Backoffice | Toda la instalación (o su sucursal); aprueba cierres y publicación |
| Administración | Backoffice | Reservas, honorarios, facturación, liquidaciones; **prepara** pagos |
| Admin de la inmobiliaria | Configuración | Usuarios, marca, maestros, reglas de comisión, auditoría |
| Soporte VectixIA | Técnico | Acceso de soporte con MFA, auditado y con aviso al admin (P-12, aprobado) |

Reglas: permisos por acción (`propiedades.publicar`, `comisiones.aprobar`…) y alcance (`propios` / `sucursal` / `todos`). Separación de funciones: quien prepara una liquidación no la aprueba. Usuarios internos con MFA obligatorio. Un usuario puede tener más de un rol.

---

## 5. Funcionalidad por módulo (con ajustes)

**M1 · Portal público** — [Alcance] completo, con estos ajustes: filtros prioritarios en MVP (operación, tipo, ubicación jerárquica con autocompletado, moneda y precio, ambientes, dormitorios, superficie, expensas, amenities principales); lista + mapa sincronizados con clustering; polígono y radio en MVP si el piloto lo valora, si no en la Fase 3. Ficha con galería, planos, video (YouTube/Vimeo embebido) y 360° (enlace embebido de Matterport/Kuula, no un visor propio). PDF de ficha básica en MVP. Registro de "Búsqueda activa" → `busquedas_activas` + oportunidad en el embudo Demanda. Favoritos con nota, comparador (3 a 4) y alertas por correo en la Fase 3.

**M2 · Propietarios** — Fase 3 (O-3). Wizard de 5 pasos [Alcance], documentos privados, preferencia tasación/valor propuesto, moderación obligatoria (Plan), deduplicación por dirección, tablero con vistas/favoritos/consultas/visitas y feedback redactado por el agente para el dueño, recomendaciones de precio.

**M3 · Inventario** — ABM, clonado, acciones masivas, código único, ciclo de estados [Alcance] con historial y motivo; multimedia con orden, portada y marca de agua; autorizaciones con vencimiento y aviso (30/15/5 días); historial de precios; titulares múltiples; control de llaves (MVP, O-16); emprendimientos (O-8); importación CSV/Excel (MVP, P0, lo primero de la Fase 2).

**M4 · CRM y agenda** — Embudos Demanda y Captación configurables; consulta → persona deduplicada → oportunidad → asignación (captador de la propiedad / reglas por zona-tipo-operación / rotativa) [Reuso]; ficha 360 con línea de tiempo (WhatsApp entrante vía Zernio incluido); tareas con SLA de primera respuesta (MVP, O-16); agenda de visitas con detección de conflictos, confirmación por correo, recordatorio y encuesta post-visita; propiedades enviadas con link de vista y reacción (MVP); tasación con ACM e informe PDF (MVP); PWA del agente para la calle (MVP).

**M5 · Operaciones y comisiones** — Fase 4. Oferta → aceptación del propietario → reserva (refuerzos, condiciones suspensivas, fecha de escritura) → cierre (precio final, moneda, tipo de cambio con fuente y fecha, honorarios por punta) → comisiones por participante (captador, cerrador, colega externo, referidor, inmobiliaria) con regla versionada → liquidación por agente y período → pago con comprobante. Adelantos y objetivos mensuales. Reversa controlada si se cae la reserva. Factura de honorarios por ARCA [Reuso].

**M6 · Marca (branding de todo el sistema, O-14)** — MVP, desde la Fase 1: se parte de la pantalla *Identidad de marca* del CRM VectixIA y se amplía. Logos (principal, negativo, isotipo/favicon), paleta de 4 colores con control de contraste, fuentes del catálogo, bordes, cabecera y banner, datos legales y matrícula. La marca publicada se aplica a portal, propietarios, backoffice/CRM, PWA, correos, PDF, marca de agua y mapa. Vista previa en vivo de portal, backoffice y PDF; borrador/publicada con historial. Tema por defecto: Manual de Marca de VectixIA.

**M7 · Diferenciadores** — Matching (Fase 3): puntaje explicable (operación y tipo obligatorios; precio dentro de ±X %; ubicación; ambientes; amenities), dispara al publicar y al bajar precio, con frecuencia máxima por destinatario. Simulador (Fase 3): gastos de escritura y sellos parametrizables por provincia, requisitos de ingreso para alquiler, ajuste de alquiler por índice, rentabilidad bruta. Termómetro (Fase 3, datos desde el MVP). Dashboard gerencial (Fase 4).

---

## 6. Modelo de datos (tablas en español)

Convenciones [Reuso]: plural, `snake_case`, `id BIGINT UNSIGNED`, `creado_en` / `actualizado_en` `DATETIME(3)` UTC, `creado_por` / `actualizado_por`, borrado lógico (`eliminado_en`) en entidades de negocio, `DECIMAL(14,2)` + `moneda CHAR(3)` (`ARS`/`USD`), `ENUM` solo para listas cerradas por código; lo que el cliente configura va en tabla. Las columnas también en español.

La columna **Fase** indica en qué fase de la sección 7 se construye la funcionalidad (MVP = Fases 1 y 2). Todas las tablas quedan definidas en el DDL de la Fase 0.

### 6.1 Seguridad y usuarios internos
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `usuarios` | Equipo interno (nombre, email, matrícula opcional, sucursal principal, activo, MFA) | MVP |
| `roles` / `permisos` / `rol_permisos` / `usuario_roles` | RBAC configurable con alcance de datos | MVP |
| `sesiones` / `refresh_tokens` / `codigos_recuperacion` | [Reuso] | MVP |
| `sucursales` / `usuario_sucursales` | Sucursales y pertenencia | MVP |
| `auditoria` | Quién, qué, cuándo, valores antes/después [Reuso] | MVP |

### 6.2 Cuentas del portal
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `cuentas_portal` | Buscadores y propietarios registrados; vínculo a `personas` | MVP |
| `sesiones_portal` | Sesiones de cuentas del portal | MVP |
| `enlaces_acceso` | Verificación de correo, enlace mágico, recuperación (hash, vencimiento, uso único) | MVP |

### 6.3 Configuración y marca
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `configuracion_inmobiliaria` | Fila única: razón social, nombre de fantasía, CUIT, condición IVA, domicilio, teléfonos, WhatsApp, redes, dominio, textos legales | MVP |
| `matriculados` | Corredores/martilleros responsables: nombre, matrícula, colegio, jurisdicción | MVP |
| `manuales_marca` | Manuales de marca de la inmobiliaria (varios; p. ej. marca principal, campaña o una propuesta para comparar). **Uno solo aplicado** a la vez; el que no se usa se puede archivar. Decisión del 06/12/2026 | MVP |
| `identidad_marca` | Versiones de cada manual (`estado` borrador/publicada/archivada; una publicada por manual): colores, fuentes, bordes, cabecera, banner, logos, favicon, marca de agua (archivo, posición, opacidad), pie "Desarrollado por". La versión publicada **del manual aplicado** genera los tokens de diseño de todo el sistema | MVP |
| `fuentes_disponibles` | Catálogo curado OFL + fuentes subidas (archivos TTF, licencia) | MVP |
| `parametros` | Clave/valor tipado (días de aviso, radio de aproximación, umbrales del termómetro…) | MVP |
| `configuracion_smtp` / `configuracion_zernio` / `canales_zernio` / `identidades_canal` | [Reuso] | MVP |
| `configuracion_mapas` | Proveedor y clave de teselas | MVP |

### 6.4 Geografía y maestros
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `ubicaciones` | Jerarquía única: `tipo` (provincia, partido, localidad, barrio, sub_barrio), `padre_id`, `nombre`, `slug`, `georef_id`, `centro POINT`, `contorno GEOMETRY` opcional | MVP |
| `tipos_propiedad` | Departamento, PH, casa, terreno, local, oficina, cochera, galpón… (configurable) | MVP |
| `amenities` | Catálogo con grupo (edificio, unidad, legal) y si es filtro del portal | MVP |
| `motivos` | Motivos tipificados: pérdida de oportunidad, baja de propiedad, rechazo de moderación, cancelación de visita | MVP |
| `tipos_cambio` | Fecha, par, tipo (oficial BNA, MEP…), valor, fuente [Reuso ampliado] | MVP |

### 6.5 Personas (contactos únicos)
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `personas` | Nombre, apellido, email, teléfono E.164, documento opcional, tipo (humana/jurídica), responsable, origen, notas | MVP |
| `persona_etiquetas` | Etiquetas libres | MVP |
| `consentimientos` | Qué aceptó, texto/versión, canal, fecha, IP; bajas | MVP |
| `personas_fusiones` | Registro de deduplicaciones (de qué id a cuál) | Fase 3 |

### 6.6 Inventario
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `propiedades` | Código único, tipo, estado, título, descripción, `ubicacion_id`, dirección privada (calle, altura, piso, depto), `coordenadas POINT SRID 4326` + `SPATIAL INDEX`, `ubicacion_publica` (exacta/aproximada/oculta), `coordenadas_publicas`, ambientes, dormitorios, baños, toilettes, cocheras, superficies (total, cubierta, semicubierta, terreno), antigüedad / a estrenar, disposición, orientación, estado de conservación, apto crédito, apto profesional, acepta mascotas, expensas ordinarias y extraordinarias + moneda, captador, sucursal, origen (backoffice / portal / importación), destacada, `emprendimiento_id` | MVP |
| `propiedad_operaciones` | Venta / alquiler / temporario por propiedad: precio, moneda, precio visible o "consultar", publicada sí/no (O-6) | MVP |
| `propiedad_amenities` | Amenities marcados | MVP |
| `propiedad_medios` | Foto, plano, video, 360°: orden, portada, archivo, variantes, ancho/alto, con marca de agua | MVP |
| `propiedad_titulares` | Personas titulares y porcentaje | MVP |
| `propiedad_estados_historial` | Estado anterior/nuevo, actor, motivo, fecha | MVP |
| `propiedad_precios_historial` | Precio anterior/nuevo por operación | MVP |
| `autorizaciones` | Exclusiva / no exclusiva, desde, hasta, operación, honorarios pactados, documento | MVP |
| `propiedad_documentos` | Privados: escritura, reglamento, expensas, impuestos | MVP (backoffice) |
| `propiedad_puntos_interes` | POIs cercanos calculados al publicar | Fase 3 |
| `emprendimientos` | Nombre, desarrolladora, estado de obra, fecha de entrega, financiación | Fase 3 |
| `llaves` / `llaves_movimientos` | Llavero, quién la tiene, retiros y devoluciones | MVP |
| `tasaciones` / `tasacion_comparables` | Visita, valores min/sug/max, método, comparables, informe | MVP |
| `importaciones` / `importacion_filas` | Lotes de importación CSV con validación y errores por fila | MVP |

### 6.7 Portal y buscadores
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `favoritos` | Cuenta, propiedad, nota privada | Fase 3 |
| `busquedas_guardadas` | Criterios estructurados, canal, frecuencia, activa | Fase 3 |
| `eventos_portal` | Vista de ficha, clic en WhatsApp, descarga PDF, favorito (sin datos personales; filtro de bots) | MVP |
| `propiedad_estadisticas_diarias` | Consolidado por día y propiedad | MVP |
| `busquedas_sin_resultado` | Criterios que no devolvieron nada (demanda insatisfecha) | Fase 3 |

### 6.8 CRM
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `consultas` | Cada entrada: persona, propiedad, canal (web, WhatsApp, Instagram, teléfono, salón, portal externo), mensaje, UTM, idempotencia | MVP |
| `embudos` / `etapas_embudo` | Demanda y Captación configurables; etapa de tipo abierta/ganada/perdida | MVP |
| `oportunidades` | Persona, embudo, etapa, responsable, propiedad (opcional), operación, monto estimado, motivo de pérdida | MVP |
| `oportunidad_historial` | Cambios de etapa y responsable [Reuso] | MVP |
| `busquedas_activas` / `busqueda_activa_ubicaciones` / `busqueda_activa_tipos` | Perfil de demanda estructurado para matching | MVP |
| `interacciones` | Línea de tiempo: llamada, nota, correo, WhatsApp, visita, propiedad enviada [Reuso] | MVP |
| `tareas` | Pendientes con vencimiento, responsable, vínculo a persona/oportunidad/propiedad | MVP |
| `visitas` | Propiedad, persona, agente, inicio/fin, estado, confirmación, interés (1–5), nota interna, devolución para el propietario | MVP |
| `propiedades_enviadas` | Selección enviada a una oportunidad, canal, vista, reacción | MVP |
| `reglas_asignacion` / `asignacion_rotativa` | [Reuso ampliado: zona, tipo, operación, sucursal] | MVP |
| `coincidencias` | Resultado del matching: propiedad, búsqueda, puntaje, detalle, notificado, estado | Fase 3 |

### 6.9 Operaciones, honorarios y comisiones
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `ofertas` | Oportunidad, propiedad, monto, moneda, condiciones, vigencia, respuesta del propietario | Fase 4 |
| `reservas` / `reserva_movimientos` | Reserva, refuerzos, devoluciones, condiciones suspensivas, fecha estimada de escritura | Fase 4 |
| `operaciones` | Cierre: tipo, precio final, moneda, tipo de cambio aplicado (valor, fuente, fecha), fecha de firma, estado | Fase 4 |
| `operacion_participantes` | Usuarios y colegas externos con su rol (captador, cerrador, colega, referidor) | Fase 4 |
| `inmobiliarias_colegas` | Inmobiliarias externas con las que se comparte | Fase 4 |
| `honorarios` | Por punta: base, porcentaje, monto, moneda, factura, cobrado | Fase 4 |
| `esquemas_comision` / `reglas_comision_versiones` | Esquemas y versiones con parámetros (JSON validado), vigencia | Fase 4 |
| `comisiones` | Por participante: base, porcentaje, monto, estado, `regla_version_id`, parámetros congelados | Fase 4 |
| `liquidaciones` / `liquidacion_items` | Agrupación por agente y período, aprobación, pago, comprobante | Fase 4 |
| `adelantos` | Adelantos a cuenta de comisiones | Fase 4 |
| `objetivos` | Objetivos mensuales por agente (para escalas) | Fase 4 |
| `configuracion_fiscal` | Condición IVA del emisor, IIBB, inicio de actividades, agente de percepción | Fase 4 |
| `puntos_venta` | Puntos de venta habilitados en ARCA por instalación | Fase 4 |
| `tipos_comprobante` | Catálogo ARCA (código, clase A/B/C/M, factura/ND/NC/FCE/recibo) | Fase 4 |
| `condiciones_iva` / `alicuotas_iva` | Catálogos ARCA (condición del receptor, alícuotas) | Fase 4 |
| `facturas` / `factura_items` / `factura_iva` / `factura_tributos` / `factura_asociados` | [Reuso ampliado] comprobantes A/B/C/M, IVA por alícuota, percepciones, comprobantes asociados de ND/NC | Fase 4 |
| `arca_certificados` / `arca_tickets` / `arca_registro` | [Reuso] certificado, ticket de acceso y pedido/respuesta de cada llamada | Fase 4 |
| `cobros` / `links_pago` / `configuracion_mercadopago` | [Reuso] para honorarios | Fase 4 |

### 6.10 Alquileres administrados (aprobado; tablas definidas en el DDL de la Fase 0, construcción en la Fase 6)
`contratos_alquiler`, `contrato_partes` (locador, locatario, garantes), `garantias`, `contrato_ajustes` (índice, periodicidad), `indices` / `indices_valores` (IPC, ICL, Casa Propia), `cuotas_alquiler`, `cobranzas_alquiler`, `liquidaciones_propietario`, `gastos_propiedad`. Fase 4.

### 6.11 Documentos, comunicaciones e integraciones
| Tabla | Para qué | Fase |
| --- | --- | --- |
| `documentos_generados` | Tipo, entidad, versión, versión de marca usada, archivo, hash | MVP |
| `plantillas_correo` | Plantillas editables por evento | MVP |
| `correos_enviados` | [Reuso] | MVP |
| `notificaciones` / `preferencias_notificacion` | Avisos dentro del sistema y preferencias por canal (SLA y llaves desde el MVP) | MVP |
| `trabajos` | Cola: tipo, carga, estado, intentos, próximo intento, error, clave de idempotencia | MVP |
| `webhooks` / `webhook_cola` / `tokens_api` / `tokens_api_uso` / `entrada_idempotencia` | [Reuso] | MVP |
| `portales_externos` / `publicaciones_externas` | Feed por portal: estado, id externo, último envío, error | Fase 5 |
| `reportes_programados` | [Reuso] | Fase 4 |

Total aproximado: 60 tablas en MVP, ~95 con todo. El DDL completo se escribe en Fase 0, una vez respondidas las preguntas de la sección 9.

---

## 7. Fases

Estimaciones gruesas en semanas de trabajo con Claude como asistente de código, sobre la velocidad real del CRM (v1 a v3 en unas tres semanas). Se recalculan al cerrar la Fase 0.

| Fase | Contenido | Salida verificable | Estimación |
| --- | --- | --- | --- |
| **0 · Definición** | DDL completo, sistema de tokens de marca, prototipo de pantallas (portal, ficha, mapa, backoffice, Kanban, marca) en lienzo, prueba de proveedor de IA (Gemini gratis vs. Claude), fuente automática del dólar MEP, investigación de feeds y competencia, verificación de "Inmora" en INPI y NIC Argentina | Decisiones cerradas, DDL aprobado, pantallas aprobadas | 1 a 1,5 |
| **1 · Fundaciones** | Repo desde el CRM v3, limpieza, RBAC granular, cuentas del portal, marca ampliada con variables CSS, cola + worker, Docker Compose, despliegue de una instalación de prueba en el VPS con dominio y HTTPS, backups | Instalación "demo" en línea, login con MFA, marca aplicada, restauración de backup probada | 1,5 a 2 |
| **2 · MVP comercial** | Importación CSV/Excel (primero), maestros y geografía, inventario completo + medios + control de llaves, portal (búsqueda, filtros, mapa con clustering, ficha, PDF básico, WhatsApp, SEO), consultas → personas → oportunidades, embudos Demanda y Captación, asignación, ficha 360, tareas con SLA de primera respuesta, agenda de visitas, tasación con ACM e informe PDF, propiedades enviadas, PWA del agente, notificaciones, eventos del portal | La instalación demo (y el piloto, cuando exista) importa su cartera, publica, recibe consultas, responde dentro del SLA, tasa, envía selecciones y gestiona visitas y llaves de punta a punta, también desde el celular | 7 a 9 |
| **Piloto 1** | Datos reales, capacitación, ajustes | Sin defectos críticos/altos; tiempos medidos | 2 a 3 (en paralelo con Fase 3) |
| **3 · Propietarios y conversión** | Portal de propietarios (wizard, documentos, moderación, tablero), cuentas de buscador (favoritos, comparador, alertas), matching, termómetro, simulador | Flujo propietario → publicación y alertas automáticas funcionando | 3 a 4 |
| **4 · Operaciones y comisiones** | Ofertas, reservas, cierres, honorarios, motor de comisiones versionado, liquidaciones, facturación ARCA A/B/C, PDFs de reserva/liquidación, dashboard gerencial, reportes | Los 5 a 10 casos reales calculan igual que la planilla del cliente | 3 a 4 |
| **5 · Escala** | Feeds a portales (según acceso real), alertas por WhatsApp con plantillas, firma electrónica, IA, aprovisionamiento automático de nuevas instalaciones, actualización masiva de versiones, paquete de instalación para hosting del cliente o PC local (guía, script de chequeo, túnel para el portal) | Alta de una inmobiliaria nueva en menos de 1 hora | 3 a 4 |
| **6 · Alquileres** (aprobado) | Contratos, ajustes por índice, cobranza, liquidación al propietario | Un mes completo de cobranza conciliado | 4 a 6 |

Cada fase cierra con sus pruebas automáticas en verde y su criterio de salida, como en el CRM.

Equivalencia con las fases del Alcance v1.3: **Fase 1 del Alcance (MVP)** = Fases 1 y 2 de este plan; **Fase 2 del Alcance** = Fases 3 y 4; **Fase 3 del Alcance** = Fases 5 y 6.

---

## 8. Riesgos principales

| Riesgo | Mitigación |
| --- | --- |
| Varias instalaciones desalineadas en versión o configuración | Una sola imagen Docker etiquetada, script de alta/actualización, migraciones automáticas al arrancar con bloqueo, inventario de versiones, chequeo de que cada `.env` apunta a su base |
| Instalaciones en hosting o PC del cliente (versiones viejas, sin backups, PC apagada) | Script de chequeo de instalación, aviso de versión desactualizada en el panel del admin, backup automático incluido en el paquete, responsabilidades en el contrato |
| Dependencia de un único VPS | Backups diarios cifrados fuera del VPS, restauración ensayada, documento de reconstrucción; segundo VPS cuando haya 10+ clientes |
| Búsqueda en mapa lenta | Índice espacial + índices compuestos por filtros reales; prueba de carga con 20.000 propiedades por instalación; caché de páginas públicas |
| Cartera inicial sucia (direcciones, duplicados, fotos) | Importador con validación por fila, normalización con Georef, pin manual, informe de calidad de datos |
| Comisiones discutidas | Casos reales, reglas versionadas y congeladas, detalle del cálculo visible, aprobación manual |
| Integraciones que no se consiguen (portales, WhatsApp) | Investigación en Fase 0; feed propio documentado como alternativa; nada se vende como integrado sin prueba |
| Riesgo legal (datos personales, publicidad, honorarios) | Textos revisados por abogado; matrícula obligatoria en documentos; consentimiento registrado |
| Alcance que crece | Backlog por fases; ideas nuevas a la fase siguiente |

---

## 9. Decisiones tomadas y preguntas abiertas

**Negocio**
- **P-1 · Piloto.** **Respuesta (05/12/2026): todavía no hay piloto.** Consecuencias:
  - Todo lo que dependía del piloto se diseña **configurable con valores por defecto razonables** (embudos, esquemas de comisión, reglas de asignación, motivos, maestros).
  - Se arma una **instalación demo** con datos de ejemplo rotulados (como el `seed` del CRM) para vender y para probar.
  - Importación desde una **plantilla CSV propia** documentada; importadores de otros sistemas cuando aparezca un cliente que los use.
  - Conseguir el piloto pasa a ser una tarea comercial en paralelo con las Fases 1 y 2; el piloto debe estar antes de cerrar el MVP. Las comisiones (Fase 4) y la facturación no salen a producción sin validarlas con casos y contador de un cliente real.
- **P-2 · Modelo comercial.** **Cerrada (05/12/2026):** **implementación + abono mensual** por instalación. **VectixIA aloja todo** (Hostinger VPS). Queda abierta la opción de que el cliente despliegue en **su propio hosting o en una PC local**:
  - Se entrega el mismo paquete (imagen Docker + `docker-compose` + guía), sin cambios de código; la instalación se valida con un script de chequeo.
  - **Hosting propio** (VPS con Docker): soportado. El cliente pone servidor, dominio y backups; VectixIA da actualizaciones y soporte remoto según contrato.
  - **PC local** (Windows con Docker Desktop): sirve bien para backoffice y CRM dentro de la oficina. Para publicar el **portal** hace falta que la PC esté siempre encendida y salir a internet con un túnel seguro (p. ej. Cloudflare Tunnel, sin abrir puertos). Se recomienda alojamiento de VectixIA para el portal.
  - Actualizaciones desde un registro privado de imágenes con credencial por cliente; el abono cubre el acceso a nuevas versiones.
  - Fuera del VPS de VectixIA, los backups y la disponibilidad son responsabilidad del cliente (queda en el contrato).
- **P-5 · Red de colegas.** **Cerrada por la decisión de una instalación por cliente:** no se comparte cartera entre inmobiliarias clientes. Las operaciones compartidas con colegas externos se registran a mano (`inmobiliarias_colegas`).
- **P-3 · Alquileres.** **Cerrada (05/12/2026):** se incluye la administración de alquileres; modelo de datos desde el día 1, módulo en la Fase 6.
- **P-4 · Comisiones.** **Cerrada (05/12/2026):** la comisión se gana **al cobrar los honorarios**, en proporción a lo cobrado (configurable a "al cerrar"). Sin piloto, estructura de reparto configurable con porcentajes de ejemplo rotulados; los 5 a 10 casos reales se piden al primer cliente antes de la Fase 4 en producción.

**Operación**
- **P-6 · Facturación.** **Cerrada (05/12/2026):** entra en el producto, con comprobantes A, B y C (y M/FCE previstos) según la condición de cada inmobiliaria (O-17).
- **P-7 · Moneda y tipo de cambio.** **Cerrada (05/12/2026):** importes en moneda original; cierres guardan cotización, fuente y fecha sin recalcular; facturas en USD con la cotización de ARCA; reportes en USD con cotización de referencia configurable, **por defecto dólar MEP**, carga automática diaria con corrección manual. La fuente automática del MEP (no hay una oficial gratuita del BCRA) se elige en Fase 0; si falla, se usa la última cargada y se avisa.
- **P-8 · Orden del MVP.** **Cerrada (05/12/2026):** portal de propietarios fuera del MVP; embudo de captación dentro del MVP.

**Técnica**
- **P-9 · Acceso al portal.** **Cerrada (05/12/2026):** correo + contraseña (con verificación de correo y recuperación por enlace) y "Ingresar con Google".
- **P-10 · IA.** **Cerrada (05/12/2026):** sí, desde la Fase 3: descripción automática de la propiedad, resumen 360 del contacto y respuesta sugerida. **Proveedor (05/12/2026):** preferencia por **Gemini en su versión gratuita** si alcanza; se prueba contra Claude en la Fase 0 con textos inmobiliarios en español. Condición: en el plan gratuito de la API de Gemini, según sus términos, Google puede usar el contenido para mejorar sus productos; por eso el plan gratuito se usa **solo con datos sin información personal** (p. ej. descripción de la propiedad desde la ficha). Resumen del contacto y respuestas sugeridas, que llevan datos personales (Ley 25.326), van por un plan pago o se anonimizan antes de enviarlos. Verificar términos y límites vigentes en la Fase 0. El proveedor queda detrás de una interfaz única para poder cambiarlo. **Resultado de la prueba (06/12/2026, `fase0/ia`):** Gemini gratis (`gemini-3.5-flash-lite`, el único tipo de modelo con cuota gratuita en la cuenta) escribe rápido (1-2 s) y sin costo, pero **inventa datos** que no están en la ficha ("al frente", "cochera cubierta", "baño completo"). Claude Opus 5.5 no inventó datos en la misma muestra, tarda 3-6 s y cuesta ~USD 0,01 por descripción (~USD 10 por cada 1.000). En los dos casos la IA **propone** y el agente **aprueba** antes de publicar. Recomendación: Claude para descripciones; Gemini gratis para tareas sin datos personales donde un error no se publica. **Decisión (06/12/2026): Claude** para las funciones de IA de la Fase 3, detrás de la interfaz única de proveedor. Gemini gratis queda solo como alternativa para tareas sin datos personales cuyo resultado no se publica.
- **P-11 · Hosting.** **Cerrada (05/12/2026):** VPS con Docker, una app y una base por cliente. Proveedor: **Hostinger VPS** (confirmado 05/12/2026). El CRM de VectixIA puede quedarse en Hostinger Web.
- **P-12 · Soporte.** **Cerrada (05/12/2026):** VectixIA tiene acceso de soporte, con MFA, registro de cada ingreso en `auditoria` y aviso al admin de la inmobiliaria.
- **P-13 · Mapas.** **Cerrada (05/12/2026):** MapTiler (plan gratuito para arrancar, clave por instalación); Protomaps autoalojado como plan B si crece el costo.
- **P-14 · Nombre del producto.** **Cerrada (05/12/2026):** **VectixIA Inmora** — *Tu inmobiliaria, conectada y en control.* (texto de presentación y alternativas al inicio de este archivo) Dominio de la demo: **`demo-inmora.vectixia.com`** (aprobado). Búsqueda de la Fase 0 hecha (`fase0/investigacion`): hubo una marca INMORA en las clases 35, 36 y 42 (vencida en 2020) e `inmora.com.ar` es de un tercero, así que "Inmora" sola no se usa como marca ni dominio. **Decisión (06/12/2026): el producto usa el subdominio `inmora.vectixia.com`** del dominio propio `vectixia.com`; no se registran dominios nuevos. Las instalaciones de cada inmobiliaria usan el dominio de la inmobiliaria.

---

## 10. Próximo paso

La **Fase 0 está terminada** (06/12/2026) y los bocetos están aprobados. Proveedor de IA decidido: **Claude** (P-10). **Fase 1 en curso** (06/12/2026): bases locales creadas con `scripts/crear-bases-locales.ps1`; base técnica tomada del CRM v3 (sesión con MFA, auditoría, migraciones) y adaptada a roles y permisos en tablas (unión de roles, alcance más amplio), marca aplicada desde el manual de marca con los tokens de la Fase 0, menú de los bocetos. Migraciones 001 a 012 aplicadas en `inmora_dev`. Pruebas: 40 unitarias y 34 de integración. Falta de la Fase 1: pantalla de Identidad de marca, usuarios y roles, cuentas del portal, cola y worker, Docker Compose, despliegue de la demo en el VPS con HTTPS y backups.
