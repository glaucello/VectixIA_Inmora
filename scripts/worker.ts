// pnpm worker → procesa la cola de trabajos (correos y, más adelante, imágenes, PDF y matching).
// En el servidor corre en su propio contenedor, al lado de la app. Se corta con Ctrl+C o SIGTERM:
// termina el trabajo en curso y sale.
import { existsSync } from 'node:fs';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda

const ESPERA_SIN_TRABAJO_MS = 2000;
const RESCATE_CADA_MS = 60_000;

async function main() {
  const { procesarUno, rescatarVencidos } = await import('../src/server/servicios/cola');
  const { MANEJADORES } = await import('../src/server/servicios/manejadores');
  const { cerrarPool } = await import('../src/server/db');

  let seguir = true;
  const parar = () => {
    if (!seguir) process.exit(1); // segundo Ctrl+C: salir ya
    seguir = false;
    console.log('[worker] cerrando: termino el trabajo en curso…');
  };
  process.on('SIGINT', parar);
  process.on('SIGTERM', parar);

  console.log(`[worker] en marcha. Tipos: ${Object.keys(MANEJADORES).join(', ')}`);
  let ultimoRescate = 0;
  while (seguir) {
    try {
      if (Date.now() - ultimoRescate > RESCATE_CADA_MS) {
        const n = await rescatarVencidos();
        if (n) console.log(`[worker] ${n} trabajo(s) interrumpido(s) vuelven a la cola`);
        ultimoRescate = Date.now();
      }
      const r = await procesarUno(MANEJADORES);
      if (r) {
        console.log(`[worker] #${r.id} ${r.tipo}: ${r.resultado}${r.error ? ` (${r.error})` : ''}`);
        continue;
      }
    } catch (e) {
      // Base caída u otro problema general: se espera y se vuelve a intentar.
      console.error('[worker] error:', e instanceof Error ? e.message : e);
    }
    await new Promise((ok) => setTimeout(ok, ESPERA_SIN_TRABAJO_MS));
  }
  await cerrarPool();
}

main().catch((e) => {
  console.error('[worker] no pudo arrancar:', e instanceof Error ? e.message : e);
  process.exit(1);
});
