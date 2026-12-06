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
