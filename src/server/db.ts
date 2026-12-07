import 'server-only';
import mysql, { type Pool, type PoolConnection } from 'mysql2/promise';
import { config } from './config';

// Un solo pool por proceso (un único proceso Node por instalación).
const global_ = globalThis as unknown as { __vxPool?: Pool };

export function pool(): Pool {
  if (!global_.__vxPool) {
    const c = config();
    global_.__vxPool = mysql.createPool({
      host: c.DB_HOST,
      port: c.DB_PORT,
      user: c.DB_USER,
      password: c.DB_PASSWORD,
      database: c.DB_NAME,
      ...seguridadConexion(c.DB_HOST),
      connectionLimit: 5,
      timezone: 'Z', // fechas en UTC (PLAN.md 4.8)
      dateStrings: false,
      decimalNumbers: false, // DECIMAL llega como texto: el dinero nunca pasa por float
      supportBigNumbers: true,
      bigNumberStrings: false,
      charset: 'utf8mb4_0900_ai_ci',
    });
    // `timezone: 'Z'` solo convierte las fechas que manda Node. Los DEFAULT CURRENT_TIMESTAMP y
    // ON UPDATE los calcula MySQL con la zona de la sesión: se fija en UTC en cada conexión nueva.
    global_.__vxPool.pool.on('connection', (cx) => {
      cx.query("SET time_zone = '+00:00'");
    });
  }
  return global_.__vxPool;
}

// MySQL 8 autentica con caching_sha2_password. Sin TLS, el primer ingreso pide la clave pública del
// servidor, y mysql2 solo la acepta si se lo permitimos. Se permite SOLO con la base en la misma
// máquina (127.0.0.1 / localhost): ahí no hay red de por medio donde alguien pueda cambiar la clave.
// Con la base en otra máquina hace falta TLS (DB_SSL=1). Excepción: DB_RED_INTERNA=1 (Docker Compose),
// donde la base está en una red interna de Docker sin salida ni puertos publicados, solo con la app.
function seguridadConexion(host: string) {
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host) || process.env.DB_RED_INTERNA === '1';
  return process.env.DB_SSL === '1' ? { ssl: {} } : { allowPublicKeyRetrieval: local };
}

const REINTENTABLES = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);
const INTENTOS = 3;

/**
 * Ejecuta `fn` dentro de una transacción: o se aplica todo o nada.
 * Si MySQL la cancela por un deadlock, se reintenta entera (hasta 3 veces), como recomienda InnoDB.
 * `fn` solo debe tocar la base: puede ejecutarse más de una vez.
 */
export async function enTransaccion<T>(fn: (cx: PoolConnection) => Promise<T>): Promise<T> {
  for (let intento = 1; ; intento++) {
    const cx = await pool().getConnection();
    let rota = false;
    try {
      await cx.beginTransaction();
      const r = await fn(cx);
      await cx.commit();
      return r;
    } catch (e) {
      try {
        await cx.rollback();
      } catch {
        rota = true; // la conexión quedó inutilizable: se descarta, y el error que vale es el original
      }
      const codigo = (e as { code?: string })?.code;
      if (codigo && REINTENTABLES.has(codigo) && intento < INTENTOS) continue;
      throw e;
    } finally {
      if (rota) cx.destroy();
      else cx.release();
    }
  }
}

export async function cerrarPool() {
  if (global_.__vxPool) {
    await global_.__vxPool.end();
    global_.__vxPool = undefined;
  }
}
