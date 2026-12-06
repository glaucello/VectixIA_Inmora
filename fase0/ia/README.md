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

**Gemini (capa gratuita, sin crédito cargado)**

- Modelo: `gemini-3.5-flash-lite`. Los modelos "lite" son los que tienen cuota gratuita; `gemini-omni-1.2-flash` tiene cuota 0 y `gemini-flash-latest` no respondió en 90 s. El script ahora prueba primero los "lite".
- 4 de 4 textos generados, entre 1,6 y 4,2 s cada uno, unos 400 tokens de entrada y 150 de salida. Costo: 0.
- Buen español y buena estructura, pero **inventa detalles chicos** que no estaban en los datos: "al frente" (2 veces), "cochera cubierta", "baño completo", "entorno tranquilo". Además repite "Excelente" en 3 de 4 textos.

**Claude:** sin probar. La cuenta de Anthropic no tiene crédito ("credit balance is too low"). Se prueba cuando se cargue crédito; con Opus, las 4 descripciones cuestan unos USD 0,03.

**Qué implica para el producto (Fase 3)**

1. La IA **propone** y el agente **aprueba** antes de publicar. Nunca se publica un texto generado sin revisión.
2. Ajustar la instrucción: prohibir orientación, estado o calidad que no estén en los datos y prohibir adjetivos de venta ("excelente", "ideal").
3. Un control automático que marque términos frecuentes inventados (al frente, contrafrente, cubierta, completo) cuando no están en los datos, para que el agente los revise.
