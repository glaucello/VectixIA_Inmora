# VectixIA Inmora · Sistema de tokens de marca (Fase 0)

Especificación de la decisión O-14: la marca de cada inmobiliaria da el look & feel de **todo el sistema**, no solo de los documentos.

- Se parte de la *Identidad de marca* del CRM VectixIA v3:
  - paleta de 5 colores del Manual de Marca;
  - catálogo de fuentes OFL autoalojadas;
  - control de contraste;
  - plantillas de PDF.
- Se convierte en **tokens de diseño** (variables CSS) que consumen todos los componentes.

| Archivo | Qué es |
|---|---|
| [src/dominio/tokens-marca.ts](../../src/dominio/tokens-marca.ts) | Implementación, sin dependencias. Estuvo acá como `tokens.ts` en la Fase 0 y pasó tal cual a la aplicación en la Fase 1. |
| [tests/unit/tokens-marca.test.ts](../../tests/unit/tokens-marca.test.ts) | 10 pruebas: contraste AA de cada par con tres marcas distintas, rechazos y respaldo. `pnpm test` |
| [vista-previa.ts](vista-previa.ts) → `vista-previa.html` | Los mismos componentes (portal, embudo, estados, mapa) con tres marcas. `node fase0/marca/vista-previa.ts` |

## 1. Lo que configura la inmobiliaria

Viene de la versión **publicada** del **manual aplicado**. La inmobiliaria puede tener varios manuales (`manuales_marca`) y aplica uno; cada manual tiene sus versiones en `identidad_marca`.

| Campo | Uso | Regla al guardar |
|---|---|---|
| `color_primario` | Títulos, enlaces, botón principal, barra activa, pines del mapa | **Bloquea** si da menos de 4,5:1 sobre blanco o sobre el fondo |
| `color_secundario` | Acentos: franjas, chips, anillo del clúster, detalles | **Avisa** si da menos de 3:1 sobre blanco; para texto y foco se oscurece automáticamente |
| `color_fondo` | Fondo de página. Tarjetas y paneles van en blanco | **Bloquea** si no es claro (la v1 no tiene tema oscuro) |
| `color_texto` | Texto corrido | **Bloquea** si da menos de 4,5:1 sobre el fondo o sobre blanco |
| `fuente_titulos`, `fuente_texto` | Del catálogo `fuentes_disponibles` | Solo del catálogo; **no se suben fuentes propias** (regla del CRM) |
| `radio_bordes` | recto / suave / redondeado | — |
| `estilo_cabecera` | clara / oscura / color | — |
| Logos, isotipo, banner, imagen OG, marca de agua | Archivos | Mismas validaciones del CRM: PNG/JPG, 2 MB, 64–5000 px, proporción 0,5–8 |

**Regla de seguridad:** si la marca publicada no pasa la revisión, por ejemplo porque se editó directo en la base, `generarTokens` usa el **tema de VectixIA**. Nunca se muestra un sistema ilegible.

**Tema por defecto = Manual de Marca de VectixIA:**

- Colores: `#142B4A` / `#16B8D4` / `#F1F5F9` / `#334155`.
- Fuentes: Sora + Inter.
- Radios suaves y cabecera clara.

Igual que en el CRM, el cian genera un **aviso** (2,4:1 sobre blanco) y se acepta, porque solo pinta acentos.

*Corrección hecha en la Fase 0:* la semilla de la migración 002 cargaba fondo `#FFFFFF`. Ahora carga `#F1F5F9`, como el CRM y la decisión O-14.

## 2. Tokens derivados

Se calculan en el servidor al publicar.

| Token | Cómo se calcula | VectixIA |
|---|---|---|
| `--marca-primario-hover` | primario + 15 % negro | `#11253F` |
| `--marca-primario-suave` | primario + 90 % blanco (ítem seleccionado) | `#E8EAED` |
| `--marca-sobre-primario` | blanco o texto, el de más contraste | `#FFFFFF` |
| `--marca-sobre-secundario` | blanco, primario o texto, el de más contraste | `#142B4A` |
| `--marca-secundario-texto` | secundario oscurecido hasta 4,5:1 sobre blanco | `#0F8194` |
| `--marca-foco` | secundario oscurecido hasta 3:1 sobre el fondo (anillo de 3 px) | `#129BB2` |
| `--marca-texto-suave` | texto + 25 % blanco (cumple 4,5:1) | `#667180` |
| `--marca-borde` / `--marca-borde-suave` | primario + 82 % / 88 % blanco | `#D5D9DE` |
| `--marca-borde-campo` | primario + 50 % blanco, oscurecido hasta 3:1 (bordes de campos, WCAG 1.4.11) | `#8A95A5` |
| `--marca-columna` | primario + 90 % fondo (columnas Kanban) | `#DBE1E8` |
| `--marca-sombra-1/2/3` | sombras del CRM teñidas con el primario | — |
| `--marca-cabecera-fondo/texto/logo` | clara: blanco + primario + logo normal; oscura: primario + logo negativo; color: secundario + texto de más contraste | — |
| `--mapa-pin`, `--mapa-pin-activo`, `--mapa-cluster*` | primario; secundario-texto; primario con anillo secundario | — |
| `--radio-sm/md/lg` | recto 2/2/4 · suave 4/8/12 (CRM) · redondeado 8/16/24 px | 4/8/12 |

Los grises derivados del tema VectixIA quedan muy cerca de los grises fijos del CRM (`#D5DEE8`, `#8EA0B5`, `#E8EEF4`), pero no son idénticos. Si se quiere igualdad exacta, se puede fijar una excepción solo para el tema por defecto. No hace falta: las pruebas de contraste pasan igual.

## 3. Tokens fijos

No dependen de la marca.

- **Estados:**
  - Valores: éxito `#15803D` y error `#B91C1C` (los del CRM), aviso `#B45309` e info `#1D4ED8`.
  - Cada uno tiene su fondo suave (+94 % blanco). Todos cumplen 4,5:1 sobre blanco y sobre su fondo suave.
  - Siempre van con **ícono y forma** (✓ ! ✕ i), así se distinguen sin depender del color.
- **Tipografía:**
  - Tamaños: 11 · 12 · 13 · **14** (base del backoffice) · 16 (base del portal) · 18 · 20 · 24 · 32 · 40 px.
  - Interlineado: 1,5 en texto y 1,25 en títulos.
  - Pesos: 400 / 600 / 700.
- **Espaciado:** grilla de 4 px (4 a 64). Objetivo táctil mínimo **44 px** (CRM).
- **Cortes de pantalla:** teléfono < 768 px, tablet 768–1023 px, escritorio ≥ 1024 px (los del CRM y sus pruebas de Playwright).
- **Capas:** cabecera 10, menú 20, modal 30, aviso 40.
- **Movimiento:** 120 ms y 200 ms; se respeta `prefers-reduced-motion`.

## 4. Dónde se aplica

| Superficie | Cómo toma la marca |
|---|---|
| Portal, Mi cuenta, portal de propietarios | `cssDeTokens()` inyectado en el `<head>` del layout raíz, generado en el servidor (sin parpadeo) |
| Backoffice / CRM | Mismos tokens: barra lateral (activo = primario), botones, Kanban (`--marca-columna`), gráficos (serie 1 primario, serie 2 secundario-texto) |
| PWA del agente | `tokensExternos().pwa`: `theme_color` = fondo de cabecera, `background_color` = fondo; íconos desde el isotipo |
| Correos | `tokensExternos().correo`: colores en línea (los clientes de correo no leen variables CSS); fuente de la marca con respaldo Arial |
| PDF | `tokensExternos().pdf` + TTF del catálogo (pdfkit, como el CRM) y plantillas clásica / moderna / compacta |
| Fotos | Marca de agua con el logo (`marca_agua_*`), aplicada con sharp al procesar |
| Mapa | Pines y clústeres con `--mapa-*`; el estilo base del mapa (MapTiler) queda neutro |

## 5. Reglas para la Fase 1

1. **Ningún componente usa colores, fuentes ni radios fijos.** Una regla de ESLint rechaza `#hex`, `rgb(` y `font-family` fuera de `tokens-marca.ts` y de los estilos base.
2. **Prueba visual:** Playwright toma las pantallas clave con dos marcas (VectixIA y una de prueba) y falla si algún texto queda por debajo de AA (axe).
3. **Publicar marca** = la revisión no da errores, se guarda la versión, se regeneran el CSS en caché, el manifiesto de la PWA y la marca de agua, y queda registro en `auditoria`.
4. **Vista previa** del borrador en portal, backoffice y PDF, con el mismo `generarTokens` del borrador antes de publicar.

## 6. Catálogo de fuentes

Hoy hay 6 fuentes, las del CRM: Inter, Sora, Roboto, Montserrat, Lato y Open Sans.

Para llegar a unas 20, se proponen (todas publicadas con licencia OFL; **confirmar la licencia de cada archivo al incorporarlo** y guardar su `OFL-*.txt`, como en el CRM):

- Sans: Poppins, DM Sans, Manrope, Work Sans, Nunito Sans, Source Sans 3, Raleway, Barlow, Rubik, IBM Plex Sans, Noto Sans.
- Serif para títulos de estilo clásico: Playfair Display, Lora, Merriweather, Libre Baskerville.

Cada una necesita sus archivos regular, seminegrita y negrita (si no tiene seminegrita, se usa la negrita, como con Lato en el CRM).
