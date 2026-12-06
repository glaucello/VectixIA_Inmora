# Fase 0 · Prueba de IA (descripciones de propiedades)

Compara **Gemini (capa gratuita)** y **Claude** redactando avisos a partir de 4 propiedades **ficticias y sin datos personales** ([muestras.ts](muestras.ts)).

1. Cargar las claves en `D:\Agencia_IA\INMOBILIARIAS\.env.local` (ya está en `.gitignore`):
   ```
   GEMINI_API_KEY=...
   ANTHROPIC_API_KEY=...
   ```
   Opcional: `CLAUDE_MODELOS=claude-opus-5-5,claude-haiku-5-5` y `GEMINI_MODELO=...`.
2. `pnpm install` (una vez) y `node comparar.ts --seco` para ver que las claves estén cargadas, sin hacer llamadas.
3. `node comparar.ts`: hace 4 llamadas por modelo y escribe `resultados/resultados-<fecha>.md` con tiempo, tokens, costo estimado, controles automáticos y los textos para revisar a mano.

Las claves nunca se imprimen ni van al informe.

## Resultado del 06/12/2026

Informe completo: [resultados/resultados-202612061703.md](resultados/resultados-202612061703.md).

**Gemini (primera corrida, capa gratuita, sin crédito cargado)**

- Modelo: `gemini-3.5-flash-lite`. Los modelos "lite" son los que tienen cuota gratuita; `gemini-omni-1.2-flash` tiene cuota 0 y `gemini-flash-latest` no respondió en 90 s. El script ahora prueba primero los "lite".
- 4 de 4 textos generados, entre 1,6 y 4,2 s cada uno, unos 400 tokens de entrada y 150 de salida. Costo: 0.
- Buen español y buena estructura, pero **inventa detalles chicos** que no estaban en los datos: "al frente" (2 veces), "cochera cubierta", "baño completo", "entorno tranquilo". Además repite "Excelente" en 3 de 4 textos.

**Claude (segunda corrida, con crédito cargado)**

Informe: [resultados/resultados-202612061732.md](resultados/resultados-202612061732.md), con Claude y Gemini lado a lado.

- Modelo: `claude-opus-5-5` (esfuerzo bajo). 4 de 4 textos, entre 3 y 6 s cada uno. Costo total: **USD 0,042** (unos USD 0,01 por descripción).
- **No inventó datos físicos**: nada de "al frente", "cochera cubierta" ni "baño completo". Usa bien lo que viene en los datos (luminoso, semicubierta, apto crédito).
- Agrega algo de relleno comercial ("zona tranquila", "uno de los barrios más dinámicos", "ideal") y a veces cierra con "Consultanos para coordinar una visita".
- En un texto antepuso un carácter invisible (U+2060) y el control de formato lo marcó. El script ahora lo limpia.
- En la misma corrida, Gemini volvió a inventar: "al frente" y "baño completo" (2 veces).

**Comparación**

| | Gemini 3.5 flash-lite (gratis) | Claude Opus 5.5 |
|---|---|---|
| Velocidad | 1-2 s | 3-6 s |
| Costo por descripción | 0 | ~USD 0,01 |
| Inventa datos | Sí (orientación, estado) | No en esta muestra |
| Relleno comercial | "Excelente", "ideal" | "zona tranquila", "ideal" |

**Recomendación para la Fase 3:** Claude para las descripciones (no inventar es lo que importa en un aviso), con el mismo flujo de aprobación del agente. Gemini gratis queda como alternativa sin costo para tareas con datos no personales donde un error no se publica (por ejemplo, sugerir etiquetas). A 1.000 descripciones por mes, Claude cuesta unos USD 10.

**Qué implica para el producto (Fase 3)**

1. La IA **propone** y el agente **aprueba** antes de publicar. Nunca se publica un texto generado sin revisión.
2. Ajustar la instrucción: prohibir orientación, estado o calidad que no estén en los datos y prohibir adjetivos de venta ("excelente", "ideal").
3. Un control automático que marque términos frecuentes inventados (al frente, contrafrente, cubierta, completo) cuando no están en los datos, para que el agente los revise.

**Decisión del usuario (06/12/2026): Claude** para la IA de la Fase 3.
