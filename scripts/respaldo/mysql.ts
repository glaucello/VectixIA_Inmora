// mysqldump y mysql (cliente) para respaldar y restaurar. La contraseña nunca va en la línea de
// comandos (la vería cualquiera con la lista de procesos): va en un archivo temporal con permisos
// solo del dueño, que se borra al terminar.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export interface Conexion {
  host: string;
  port: number;
  user: string;
  password: string;
}

const CARPETAS_WINDOWS = ['C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin', 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin'];

/** Ruta de mysqldump/mysql: MYSQL_BIN_DIR, después el PATH, después la instalación típica de Windows. */
export function binario(nombre: 'mysqldump' | 'mysql'): string {
  const exe = process.platform === 'win32' ? `${nombre}.exe` : nombre;
  const carpetas = [process.env.MYSQL_BIN_DIR, ...(process.env.PATH ?? '').split(path.delimiter), ...(process.platform === 'win32' ? CARPETAS_WINDOWS : [])];
  for (const c of carpetas) if (c && existsSync(path.join(c, exe))) return path.join(c, exe);
  throw new Error(`No encuentro ${exe}. Indicá su carpeta en MYSQL_BIN_DIR.`);
}

const comillas = (v: string) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

async function conOpciones<T>(c: Conexion, fn: (archivo: string) => Promise<T>): Promise<T> {
  const carpeta = await mkdtemp(path.join(tmpdir(), 'inmora-mysql-'));
  const archivo = path.join(carpeta, 'cliente.cnf');
  try {
    await writeFile(archivo, `[client]\nhost=${comillas(c.host)}\nport=${c.port}\nuser=${comillas(c.user)}\npassword=${comillas(c.password)}\n`, { mode: 0o600 });
    return await fn(archivo);
  } finally {
    await rm(carpeta, { recursive: true, force: true });
  }
}

function correr(exe: string, args: string[], entrada?: string): Promise<void> {
  return new Promise((ok, mal) => {
    const p = spawn(exe, args, { stdio: [entrada ? 'pipe' : 'ignore', 'ignore', 'pipe'], windowsHide: true });
    let error = '';
    p.stderr!.on('data', (d: Buffer) => (error += d.toString()));
    if (entrada) {
      const r = createReadStream(entrada);
      r.on('error', mal);
      r.pipe(p.stdin!);
      p.stdin!.on('error', () => {}); // si el proceso falla, el error real llega por stderr
    }
    p.on('error', mal);
    p.on('close', (codigo) => {
      // Advertencias de mysql que no son errores (p. ej. sobre la contraseña en archivo).
      const limpio = error.split(/\r?\n/).filter((l) => l.trim() && !/\[Warning\]/i.test(l)).join('\n');
      if (codigo === 0) ok();
      else mal(new Error(`${path.basename(exe)} terminó con error ${codigo}: ${limpio.slice(0, 800)}`));
    });
  });
}

/** Volcado consistente (una transacción) de la base completa, sin bloquear a la app. */
export function volcar(c: Conexion, base: string, destino: string): Promise<void> {
  return conOpciones(c, (cnf) =>
    correr(binario('mysqldump'), [
      `--defaults-extra-file=${cnf}`,
      '--single-transaction',
      '--quick',
      '--routines',
      '--triggers',
      '--events',
      '--no-tablespaces',
      '--set-gtid-purged=OFF',
      '--hex-blob',
      '--default-character-set=utf8mb4',
      `--result-file=${destino}`,
      base,
    ]),
  );
}

/** Carga un volcado en una base existente. */
export function cargar(c: Conexion, base: string, origen: string): Promise<void> {
  return conOpciones(c, (cnf) => correr(binario('mysql'), [`--defaults-extra-file=${cnf}`, '--default-character-set=utf8mb4', '--binary-mode', base], origen));
}
