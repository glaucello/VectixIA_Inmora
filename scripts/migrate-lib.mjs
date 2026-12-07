// Runner mínimo de migraciones (PLAN.md 4.8): aplica en orden los .sql de db/migraciones
// que no figuren en schema_migrations. Son solo hacia adelante.
// En JavaScript plano (sin TypeScript) para que también corra dentro del build (Docker)
// con `node`, sin depender de herramientas de desarrollo. Tipos en migrate-lib.d.mts.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { cargarGeografia } from './geografia-lib.mjs';

// MySQL 8 autentica con caching_sha2_password. Sin TLS, el primer ingreso pide la clave pública del
// servidor, y mysql2 solo la acepta si se lo permitimos. Se permite SOLO con la base en la misma
// máquina (127.0.0.1 / localhost): ahí no hay red de por medio donde alguien pueda cambiar la clave.
// Con la base en otra máquina hace falta TLS (DB_SSL=1). Excepción: DB_RED_INTERNA=1 (Docker Compose),
// donde la base está en una red interna de Docker sin salida ni puertos publicados, solo con la app.
/** @param {string} host */
export function seguridadConexion(host) {
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host) || process.env.DB_RED_INTERNA === '1';
  return process.env.DB_SSL === '1' ? { ssl: {} } : { allowPublicKeyRetrieval: local };
}

/** @param {import('./migrate-lib.d.mts').OpcionesMigracion} o */
export async function migrar(o) {
  const carpeta = o.carpeta ?? path.resolve(process.cwd(), 'db/migraciones');
  const log = o.log ?? console.log;
  const cx = await mysql.createConnection({
    host: o.host,
    port: o.port,
    user: o.user,
    password: o.password,
    database: o.database,
    ...seguridadConexion(o.host),
    multipleStatements: true, // solo en el runner, nunca en la app
    timezone: 'Z',
  });
  // Bloqueo: si arrancan dos procesos a la vez (app y otra réplica), uno espera al otro.
  const [[{ ok }]] = /** @type {any} */ (await cx.query("SELECT GET_LOCK('inmora_migraciones', 120) AS ok"));
  if (ok !== 1) {
    await cx.end();
    throw new Error('Otro proceso está aplicando las migraciones y no terminó en 2 minutos.');
  }
  try {
    await cx.query("SET time_zone = '+00:00'"); // fechas en UTC (PLAN.md 4.8)
    await cx.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(255) NOT NULL PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      aplicada_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const [filas] = await cx.query('SELECT version, checksum FROM schema_migrations');
    const aplicadas = new Map(/** @type {{version: string, checksum: string}[]} */ (filas).map((f) => [f.version, f.checksum]));

    const archivos = readdirSync(carpeta).filter((f) => /^\d{3,}_.+\.sql$/.test(f)).sort();
    /** @type {string[]} */
    const nuevas = [];
    for (const archivo of archivos) {
      // Fin de línea normalizado: el checksum es el mismo en Windows y en Linux.
      const sql = readFileSync(path.join(carpeta, archivo), 'utf8').replace(/\r\n/g, '\n');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previa = aplicadas.get(archivo);
      if (previa) {
        if (previa !== checksum) {
          throw new Error(`La migración ${archivo} cambió después de aplicarse. Las migraciones no se editan: creá una nueva.`);
        }
        continue;
      }
      log(`Aplicando ${archivo}…`);
      await cx.query(sql);
      await cx.query('INSERT INTO schema_migrations (version, checksum) VALUES (?, ?)', [archivo, checksum]);
      nuevas.push(archivo);
    }
    log(nuevas.length ? `Listo: ${nuevas.length} migración(es) aplicada(s).` : 'La base ya estaba al día.');
    // Datos base que no entran en una migración por su tamaño (geografía de Georef). Idempotente.
    if (o.datosBase !== false && existsSync(o.archivoGeografia ?? path.resolve(process.cwd(), 'db/datos/georef.json'))) {
      await cargarGeografia(cx, { archivo: o.archivoGeografia, log });
    }
    return nuevas;
  } finally {
    await cx.query("SELECT RELEASE_LOCK('inmora_migraciones')").catch(() => {});
    await cx.end();
  }
}
