// pnpm empaquetar → arma dist/ con los procesos que corren fuera de Next dentro del contenedor:
//   dist/worker.mjs       cola de trabajos (pnpm worker en la PC)
//   dist/crear-admin.mjs  alta del primer administrador
//   dist/migrar.mjs       migraciones al arrancar
//   dist/respaldar.mjs, dist/restaurar.mjs, dist/respaldo-programado.mjs   respaldos (contenedor respaldo)
// Cada uno es un solo archivo con sus dependencias adentro; así la imagen no necesita tsx ni el
// código fuente. Solo queda afuera argon2 (binario nativo), que ya trae la salida standalone de Next.
import { build } from 'esbuild';

await build({
  entryPoints: {
    worker: 'scripts/worker.ts',
    'crear-admin': 'scripts/crear-admin.ts',
    migrar: 'scripts/migrar-al-arrancar.mjs',
    respaldar: 'scripts/respaldar.ts',
    restaurar: 'scripts/restaurar.ts',
    'respaldo-programado': 'scripts/respaldo-programado.ts',
  },
  outdir: 'dist',
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Igual que en el servidor de Next: `import 'server-only'` resuelve a un módulo vacío.
  conditions: ['react-server'],
  external: ['@node-rs/argon2'],
  // Dependencias CommonJS dentro de un módulo ES: necesitan require.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  legalComments: 'none',
  logLevel: 'info',
});
