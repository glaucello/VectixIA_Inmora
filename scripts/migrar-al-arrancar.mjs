// Contenedor de la app: aplica las migraciones pendientes antes de levantar el servidor
// (Dockerfile → node dist/migrar.mjs && node server.js). Si falla, el contenedor no arranca y el
// error queda en `docker compose logs app`. Con bloqueo en MySQL: dos arranques a la vez no se pisan.
import { migrar } from './migrate-lib.mjs';

const faltan = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'].filter((k) => !process.env[k]);
if (faltan.length) {
  console.error(`[migraciones] Faltan variables de entorno: ${faltan.join(', ')}`);
  process.exit(1);
}

// La base puede tardar unos segundos más en aceptar conexiones aunque el contenedor figure listo.
for (let intento = 1; ; intento++) {
  try {
    await migrar({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      carpeta: process.env.MIGRACIONES_DIR,
      log: (m) => console.log(`[migraciones] ${m}`),
    });
    break;
  } catch (e) {
    const codigo = /** @type {{ code?: string }} */ (e)?.code;
    const deConexion = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST'].includes(codigo ?? '');
    if (deConexion && intento < 30) {
      console.log(`[migraciones] la base todavía no responde (${codigo}); reintento en 2 s…`);
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }
    console.error('[migraciones] Error:', e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
