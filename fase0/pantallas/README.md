# VectixIA Inmora · Bocetos de pantallas (Fase 0)

Prototipo navegable en un solo archivo: [pantallas.html](pantallas.html). Se abre con doble clic. Arriba hay un selector de pantalla y un selector de **marca** (VectixIA, Inmobiliaria del Parque, Bordó Propiedades) para ver el mismo sistema con tres identidades.

- Se genera con `node fase0/pantallas/pantallas.ts`.
- Todos los colores, fuentes y radios salen de los tokens de [fase0/marca](../marca/TOKENS.md). No hay un solo color fijo de marca.
- Los datos son ficticios.

| # | Pantalla | Qué valida |
|---|---|---|
| 1 | Portal · inicio | Buscador con operación, ubicación, tipo y precio; destacadas; llamado a tasación (alimenta el embudo de captación) |
| 2 | Portal · resultados | Filtros como chips, lista + mapa sincronizados, pines y clústeres con la marca, "Dibujar zona", crear alerta |
| 3 | Portal · ficha | Galería, datos clave, ubicación **aproximada** (O-15), cercanías, caja de contacto con WhatsApp / Consultar / Agendar visita, guardar, comparar, PDF |
| 4 | Backoffice · propiedades | Estados con ícono, **llaves** y **autorización por vencer** en la grilla, **importar Excel/CSV** (O-16) |
| 5 | Backoffice · embudo de demanda | Kanban con **SLA de primera respuesta** (aviso y vencido), propiedades enviadas y reacción, devolución de visita |
| 6 | Backoffice · embudo de captación | Contacto → Tasación agendada → Tasada (resultado del **ACM**) → Autorización → Publicada |
| 7 | Backoffice · identidad de marca | Logos, 4 colores con aviso de contraste, fuentes del catálogo, bordes, cabecera, marca de agua, "Desarrollado por", vista previa |
| 8 | App del agente (celular) | Agenda del día con llave, sacar fotos, cómo llegar; **devolución de la visita** con texto aparte para el propietario y devolución de la llave |

## Logos

- Con la marca VectixIA, las cabeceras muestran el **logo del Manual de Marca** (`marca/logo-horizontal-transparente.png`, el mismo del CRM v3). La barra de los bocetos usa la versión blanca (`marca/logo-vectixia-blanco.png`, del sitio web).
- Los logos van embebidos en el HTML, así el archivo sigue abriendo solo.
- Las dos marcas de ejemplo no tienen logo cargado: muestran el nombre en texto, que es lo que hará el sistema cuando la inmobiliaria todavía no subió su logo.

## Para revisar

- Diseño de la portada: hoy usa "buscador" (`estilo_portada`); las variantes "imagen" y "dividida" se bocetan en la Fase 2.
- Bordó Propiedades: con un secundario claro (beige), el pin activo queda gris amarronado. Se distingue por tamaño, pero conviene sumar un borde del primario en la Fase 2.
- Fotos y mapa son de relleno. En el producto, el mapa es MapLibre + MapTiler (P-13) y las fotos se procesan con sharp, sin EXIF ni GPS.
- La vista previa carga las fuentes desde Google Fonts. En el producto van autoalojadas.
