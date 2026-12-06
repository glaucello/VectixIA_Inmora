// Fase 0 · Prueba de IA: descripciones de propiedades con Gemini (capa gratuita) y Claude.
// Uso:  cd fase0/ia && node comparar.ts
//
// Claves en D:\Agencia_IA\INMOBILIARIAS\.env.local (fuera del repo):
//   GEMINI_API_KEY=...
//   ANTHROPIC_API_KEY=...
// Opcionales:
//   GEMINI_MODELO=gemini-...            (si no está, se elige un "flash" de la lista de modelos)
//   CLAUDE_MODELOS=claude-opus-5-5,claude-haiku-5-5   (separados por coma)
//
// Las claves nunca se imprimen ni se escriben en los resultados.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { MUESTRAS, SISTEMA, pedido, type Muestra } from './muestras.ts';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const ENV = RAIZ + '.env.local';
if (existsSync(ENV)) process.loadEnvFile(ENV);

// USD por millón de tokens (entrada, salida). Tabla de Anthropic al 03/11/2026.
const PRECIOS: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};

interface Resultado {
  proveedor: string; modelo: string; muestra: string;
  texto?: string; error?: string;
  ms: number; entrada?: number; salida?: number; usd?: number;
}

// ---------- Claude (SDK oficial) ----------
async function conClaude(modelo: string, m: Muestra): Promise<Resultado> {
  const client = new Anthropic();
  const t0 = performance.now();
  const base = { proveedor: 'Claude', modelo, muestra: m.id };
  try {
    const r = await client.messages.create({
      model: modelo,
      max_tokens: 2000,
      system: SISTEMA,
      output_config: { effort: 'low' }, // texto corto y simple
      messages: [{ role: 'user', content: pedido(m) }],
    });
    const ms = Math.round(performance.now() - t0);
    if (r.stop_reason === 'refusal') {
      return { ...base, ms, error: `rechazado (${r.stop_details?.category ?? 'sin categoría'})` };
    }
    const texto = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    const precio = PRECIOS[modelo];
    const usd = precio ? (r.usage.input_tokens * precio[0] + r.usage.output_tokens * precio[1]) / 1e6 : undefined;
    return { ...base, ms, texto, entrada: r.usage.input_tokens, salida: r.usage.output_tokens, usd };
  } catch (e) {
    const ms = Math.round(performance.now() - t0);
    if (e instanceof Anthropic.AuthenticationError) return { ...base, ms, error: 'clave inválida (401)' };
    if (e instanceof Anthropic.RateLimitError) return { ...base, ms, error: 'límite de uso (429)' };
    if (e instanceof Anthropic.APIError) return { ...base, ms, error: `error ${e.status}: ${e.message}` };
    return { ...base, ms, error: String(e) };
  }
}

// ---------- Gemini (REST de Google) ----------
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const cabGemini = () => ({ 'x-goog-api-key': process.env.GEMINI_API_KEY!, 'content-type': 'application/json' });

async function elegirModeloGemini(): Promise<string> {
  if (process.env.GEMINI_MODELO) return process.env.GEMINI_MODELO;
  const r = await fetch(`${GEMINI}/models?pageSize=200`, { headers: cabGemini(), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`no se pudo listar modelos de Gemini (${r.status})`);
  const { models = [] } = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const nombres = models.filter((x) => x.supportedGenerationMethods?.includes('generateContent')).map((x) => x.name.replace('models/', ''));
  // Primero los "flash-lite" (incluidos en la capa gratuita), del más nuevo al más viejo.
  const version = (n: string) => Number(/^gemini-(\d+(?:\.\d+)?)-flash-lite$/.exec(n)?.[1] ?? 0);
  const candidatos = nombres.filter((n) => version(n) > 0).sort((x, y) => version(y) - version(x));
  // No todos los modelos tienen cuota en la capa gratuita: se prueba con un pedido mínimo.
  for (const m of candidatos) {
    const p = await fetch(`${GEMINI}/models/${m}:generateContent`, {
      method: 'POST', headers: cabGemini(), signal: AbortSignal.timeout(60000),
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Respondé solo: ok' }] }], generationConfig: { maxOutputTokens: 20 } }),
    });
    if (p.ok) return m;
    console.log(`Gemini ${m}: sin cuota disponible (${p.status}), pruebo otro modelo.`);
  }
  throw new Error('ningún modelo "flash" tiene cuota gratuita disponible; definí GEMINI_MODELO');
}

async function conGemini(modelo: string, m: Muestra): Promise<Resultado> {
  const t0 = performance.now();
  const base = { proveedor: 'Gemini', modelo, muestra: m.id };
  try {
    const r = await fetch(`${GEMINI}/models/${modelo}:generateContent`, {
      method: 'POST', headers: cabGemini(), signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SISTEMA }] },
        contents: [{ role: 'user', parts: [{ text: pedido(m) }] }],
        generationConfig: { maxOutputTokens: 2000 },
      }),
    });
    const ms = Math.round(performance.now() - t0);
    const j = (await r.json()) as any;
    if (!r.ok) return { ...base, ms, error: `error ${r.status}: ${j?.error?.message ?? ''}` };
    const texto = (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
    const u = j.usageMetadata ?? {};
    const salida = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
    return { ...base, ms, texto: texto || undefined, error: texto ? undefined : `sin texto (${j.candidates?.[0]?.finishReason})`, entrada: u.promptTokenCount, salida, usd: 0 };
  } catch (e) {
    return { ...base, ms: Math.round(performance.now() - t0), error: String(e) };
  }
}

// ---------- Controles automáticos (la calidad la juzga una persona) ----------
// Algunos modelos agregan caracteres invisibles (p. ej. U+2060) que rompen el formato.
const limpiar = (t = '') => t.replace(/[​-‍⁠﻿]/g, '');

function controles(texto = ''): string[] {
  texto = limpiar(texto);
  const avisos: string[] = [];
  const titulo = /^T[IÍ]TULO:\s*(.+)$/im.exec(texto)?.[1]?.trim();
  const desc = /DESCRIPCI[OÓ]N:\s*([\s\S]+)$/i.exec(texto)?.[1]?.trim();
  if (!titulo || !desc) avisos.push('no respeta el formato');
  if (titulo && titulo.length > 70) avisos.push(`título de ${titulo.length} caracteres`);
  const palabras = desc ? desc.split(/\s+/).length : 0;
  if (desc && (palabras < 80 || palabras > 130)) avisos.push(`${palabras} palabras`);
  if (/\b(USD|U\$S|ARS|\$)\s?\d/.test(desc ?? '') && !/expensas/i.test(desc ?? '')) avisos.push('menciona un precio');
  return avisos;
}

// ---------- Principal ----------
if (process.argv.includes('--seco')) {
  // Prueba sin llamar a ninguna API: muestra qué se enviaría y qué claves hay (sin mostrarlas).
  console.log(`Claves: Anthropic ${process.env.ANTHROPIC_API_KEY ? 'cargada' : 'falta'} · Gemini ${process.env.GEMINI_API_KEY ? 'cargada' : 'falta'}`);
  console.log(`Modelos Claude: ${(process.env.CLAUDE_MODELOS ?? 'claude-opus-5-5')} · Gemini: ${process.env.GEMINI_MODELO ?? '(se elige de la lista)'}`);
  console.log(`${MUESTRAS.length} propiedades. Primer pedido:\n${pedido(MUESTRAS[0]).slice(0, 300)}…`);
  console.log('Control de formato con un texto de ejemplo:', controles('TÍTULO: Depto 3 amb\nDESCRIPCIÓN: corto'));
  process.exit(0);
}

const resultados: Resultado[] = [];
const claudeModelos = (process.env.CLAUDE_MODELOS ?? 'claude-opus-5-5').split(',').map((s) => s.trim()).filter(Boolean);

if (process.env.ANTHROPIC_API_KEY) {
  for (const modelo of claudeModelos) for (const m of MUESTRAS) {
    process.stdout.write(`Claude ${modelo} · ${m.id} … `);
    const r = await conClaude(modelo, m); resultados.push(r);
    console.log(r.error ?? `${r.ms} ms`);
  }
} else console.log('ANTHROPIC_API_KEY no está en .env.local: se omite Claude.');

if (process.env.GEMINI_API_KEY) {
  try {
    const modelo = await elegirModeloGemini();
    for (const m of MUESTRAS) {
      process.stdout.write(`Gemini ${modelo} · ${m.id} … `);
      const r = await conGemini(modelo, m); resultados.push(r);
      console.log(r.error ?? `${r.ms} ms`);
      await new Promise((ok) => setTimeout(ok, 4500)); // capa gratuita: pocas solicitudes por minuto
    }
  } catch (e) { console.log(`Gemini: ${(e as Error).message}`); }
} else console.log('GEMINI_API_KEY no está en .env.local: se omite Gemini.');

if (!resultados.length) { console.log(`\nNada que comparar. Cargá las claves en ${ENV}`); process.exit(1); }

// ---------- Informe ----------
const ahora = new Date();
const sello = ahora.toISOString().slice(0, 16).replace(/[-:T]/g, '');
let md = `# Prueba de IA · descripciones de propiedades\n\nFecha: ${ahora.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour12: false })}. Datos ficticios, sin datos personales.\n\n`;
md += '| Proveedor | Modelo | Propiedad | ms | Tokens entrada / salida | USD | Controles |\n|---|---|---|---|---|---|---|\n';
for (const r of resultados) {
  const c = r.error ? `**${r.error}**` : (controles(r.texto).join('; ') || 'ok');
  md += `| ${r.proveedor} | ${r.modelo} | ${r.muestra} | ${r.ms} | ${r.entrada ?? '-'} / ${r.salida ?? '-'} | ${r.usd === undefined ? '-' : r.usd.toFixed(5)} | ${c} |\n`;
}
for (const m of MUESTRAS) {
  md += `\n## ${m.id}\n\n<details><summary>Datos enviados</summary>\n\n\`\`\`json\n${JSON.stringify(m.datos, null, 2)}\n\`\`\`\n</details>\n`;
  for (const r of resultados.filter((x) => x.muestra === m.id)) {
    md += `\n### ${r.proveedor} · ${r.modelo}\n\n${r.texto ? r.texto.replace(/\n/g, '\n\n') : `_${r.error}_`}\n`;
  }
}
md += '\n## Revisión humana\n\nPara cada texto: ¿inventa algo que no está en los datos?, ¿suena natural en rioplatense?, ¿se publicaría sin tocar?\n';

mkdirSync(new URL('./resultados/', import.meta.url), { recursive: true });
const salida = new URL(`./resultados/resultados-${sello}.md`, import.meta.url);
writeFileSync(salida, md);
console.log(`\nInforme: ${fileURLToPath(salida)}`);
