// Corre antes de `next build` (script "build"; PLAN-PRUEBAS 3.5).
// Solo migra si MIGRAR_EN_BUILD=1 (se activa en las variables del servidor). Así el CI y los builds
// locales no tocan ninguna base. Si está activado y la migración falla, el build falla y el
// despliegue no sigue: el error queda en el log del build.
import { migrar } from './migrate-lib.mjs';

if (process.env.MIGRAR_EN_BUILD !== '1') {
  console.log('[migraciones] MIGRAR_EN_BUILD no está activado: el build no toca la base.');
  process.exit(0);
}

const faltan = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'].filter((k) => !process.env[k]);
if (faltan.length) {
  console.error(`[migraciones] Faltan variables de entorno: ${faltan.join(', ')}`);
  process.exit(1);
}

try {
  await migrar({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    log: (m) => console.log(`[migraciones] ${m}`),
  });
} catch (e) {
  console.error('[migraciones] Error:', e instanceof Error ? e.message : e);
  process.exit(1);
}
