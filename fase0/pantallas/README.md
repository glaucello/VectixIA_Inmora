# VectixIA Inmora · Bocetos de pantallas (Fase 0)

Prototipo navegable en un solo archivo: [pantallas.html](pantallas.html). Se abre con doble clic. Arriba hay un selector de pantalla y un selector de **marca** (VectixIA, Inmobiliaria del Parque, Bordó Propiedades) para ver el mismo sistema con tres identidades.

- Se genera con `node fase0/pantallas/pantallas.ts`.
- Todos los colores, fuentes y radios salen de los tokens de [fase0/marca](../marca/TOKENS.md). No hay un solo color fijo de marca.
- Los datos son ficticios.

| # | Pantalla | Qué valida |
|---|---|---|
| 1 | Portal · inicio | Abre con el **mapa de la zona** (trazado de La Plata) y las propiedades con su precio; buscador al costado; destacadas; llamado a tasación |
| 2 | Portal · resultados | Filtros como botones, lista + mapa sincronizados, pines con precio y clústeres, "Dibujar zona", crear alerta |
| 3 | Portal · ficha | Galería, datos clave, ubicación **aproximada** (O-15), cercanías, contacto por WhatsApp / Consultar / Agendar visita, guardar, comparar, PDF |
| 4 | Backoffice · panel | Lo que hay que resolver hoy (SLA, llaves, autorizaciones), agenda del día, embudo de los últimos 30 días |
| 5 | Backoffice · propiedades | Estados con ícono, **llaves** y **autorización por vencer** en la grilla, **importar Excel/CSV** (O-16) |
| 6 | Backoffice · embudo de demanda | Kanban con **SLA de primera respuesta**, propiedades enviadas, devolución de visita; botón "Mover" como alternativa al arrastre |
| 7 | Backoffice · embudo de captación | Contacto → Tasación agendada → Tasada (**ACM**) → Autorización → Publicada |
| 8 | Backoffice · agenda | Semana con visitas, tasaciones y firmas por color y leyenda; vista día / semana / mes |
| 9 | Backoffice · personas | Interesados, propietarios y colegas; **consentimiento** (Ley 25.326); ficha con historial |
| 10 | Backoffice · identidad de marca | **Varios manuales de marca** guardados, uno solo aplicado (botón "Aplicar"); editor del manual: logos, 4 colores con aviso de contraste, fuentes del catálogo, bordes, cabecera, marca de agua, vista previa |
| 11 | App del agente (celular) | Agenda del día con llave, sacar fotos, cómo llegar; **devolución de la visita** y devolución de la llave |

## Diseño y accesibilidad

- Íconos SVG de trazo (sin emojis ni símbolos unicode), datos de las fichas en una fila con íconos.
- Todo se opera con teclado: enlaces, filtros (con estado presionado), segmentos, pines del mapa y tarjetas del kanban.
- El botón Atrás del navegador vuelve a la pantalla anterior; cada pantalla tiene su dirección (`#agenda`, `?marca=parque`).
- Sin desborde horizontal en celular (390 px); en el backoffice las tablas se desplazan dentro de su caja.

## Logos

- Con la marca VectixIA, las cabeceras muestran el **logo del Manual de Marca** (`marca/logo-horizontal-transparente.png`, el mismo del CRM v3). La barra de los bocetos usa la versión blanca (`marca/logo-vectixia-blanco.png`, del sitio web).
- Los logos van embebidos en el HTML, así el archivo sigue abriendo solo.
- Las dos marcas de ejemplo tienen logos **inventados** (ficticios), dibujados en SVG dentro de `pantallas.ts`:
  - **Inmobiliaria del Parque:** techo a dos aguas con la copa de un árbol en dorado. Títulos en Montserrat.
  - **Bordó Propiedades:** puerta de arco en bordó con la hoja en beige. Títulos en Roboto.
- Cada logo tiene versión principal, negativa e isotipo, que se ven en *Identidad de marca*. En la cabecera se elige la versión con el token `--marca-cabecera-logo` (cabecera oscura → negativo).

## Para revisar

- Diseño de la portada: hoy usa "buscador" (`estilo_portada`); las variantes "imagen" y "dividida" se bocetan en la Fase 2.
- Bordó Propiedades: con un secundario claro (beige), el pin activo queda gris amarronado. Se distingue por tamaño, pero conviene sumar un borde del primario en la Fase 2.
- Fotos y mapa son de relleno. En el producto, el mapa es MapLibre + MapTiler (P-13) y las fotos se procesan con sharp, sin EXIF ni GPS.
- La vista previa carga las fuentes desde Google Fonts. En el producto van autoalojadas.
