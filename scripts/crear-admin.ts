// pnpm crear-admin → crea el primer usuario con el rol de administrador.
// La contraseña se escribe en la terminal (no se muestra) y se guarda solo como hash argon2id.
// La verificación en dos pasos se configura en el primer ingreso al backoffice.
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda

function preguntar(texto: string, oculto = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) {
      const rlConSalida = rl as unknown as { _writeToOutput: (s: string) => void };
      rlConSalida._writeToOutput = (s: string) => {
        if (s.startsWith(texto)) process.stdout.write(texto);
        else if (s.includes('\n') || s.includes('\r')) process.stdout.write('\n');
      };
    }
    rl.question(texto, (r) => {
      rl.close();
      resolve(r);
    });
  });
}

async function main() {
  // Se corre con --conditions=react-server para que `import 'server-only'` resuelva como en el servidor de Next.
  const { crearUsuario } = await import('../src/server/servicios/auth');
  const { cerrarPool } = await import('../src/server/db');

  console.log('Alta del primer administrador de VectixIA Inmora\n');
  const email = (await preguntar('Correo: ')).trim();
  const nombre = (await preguntar('Nombre y apellido: ')).trim();
  const clave = await preguntar('Contraseña (mínimo 12 caracteres): ', true);
  const repetida = await preguntar('Repetí la contraseña: ', true);
  if (clave !== repetida) throw new Error('Las contraseñas no coinciden.');
  if (!email.includes('@') || !nombre) throw new Error('Correo o nombre inválidos.');

  const id = await crearUsuario({ email, nombre, roles: ['admin'], clave });
  console.log(`\nListo: administrador creado (id ${id}). Entrá al backoffice para configurar la verificación en dos pasos.`);
  await cerrarPool();
}

main().catch((e) => {
  console.error('\nNo se pudo crear el administrador:', e instanceof Error ? e.message : e);
  process.exit(1);
});
