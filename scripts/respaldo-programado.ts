// Respaldo diario: corre como proceso aparte (contenedor "respaldo" de Docker Compose).
// Hace un respaldo por día a la hora RESPALDO_HORA (por defecto 03:00, hora de TZ) y sigue esperando.
// Si un respaldo falla lo deja en el registro y vuelve a intentar al día siguiente.
import { existsSync } from 'node:fs';
import { respaldarYContar } from './respaldar';
import { proximaEjecucion } from './respaldo/entorno';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f);

const hora = process.env.RESPALDO_HORA || '03:00';
let espera: NodeJS.Timeout | null = null;
let corriendo = false;
let salir = false;

function programar() {
  const proxima = proximaEjecucion(hora);
  console.log(`[respaldo] Próximo respaldo: ${proxima.toLocaleString('es-AR')} (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`);
  // setTimeout admite hasta ~24,8 días: alcanza para un día.
  espera = setTimeout(async () => {
    corriendo = true;
    try {
      await respaldarYContar();
    } catch (e) {
      console.error('[respaldo] Error:', e instanceof Error ? e.message : e);
    } finally {
      corriendo = false;
    }
    if (salir) process.exit(0);
    programar();
  }, proxima.getTime() - Date.now());
}

for (const s of ['SIGINT', 'SIGTERM'] as const) {
  process.on(s, () => {
    salir = true;
    if (espera) clearTimeout(espera);
    // Si hay un respaldo en curso, se deja terminar (el .parcial no queda a medias como bueno).
    if (!corriendo) process.exit(0);
    console.log('[respaldo] cerrando: termino el respaldo en curso…');
  });
}

proximaEjecucion(hora); // valida el formato antes de quedar esperando
programar();
