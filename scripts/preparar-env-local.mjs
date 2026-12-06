// pnpm preparar-env → completa .env.local con lo que falta para correr la app en la PC:
// dirección local y secretos nuevos al azar (tokens de sesión y clave de cifrado del segundo factor).
// No toca lo que ya está ni muestra ningún valor. Los datos de la base los carga scripts/crear-bases-locales.ps1.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ARCHIVO = '.env.local';
const texto = existsSync(ARCHIVO) ? readFileSync(ARCHIVO, 'utf8') : '';
const tiene = (k) => new RegExp(String.raw`^\s*${k}\s*=\s*\S`, 'm').test(texto);
const azar = (n) => randomBytes(n).toString('base64url');

const valores = {
  APP_URL: 'http://127.0.0.1:3010',
  JWT_ACCESS_SECRET: azar(48),
  JWT_REFRESH_SECRET: azar(48),
  MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
};
const faltan = Object.keys(valores).filter((k) => !tiene(k));
if (!faltan.length) {
  console.log('.env.local ya tiene todo lo necesario. No cambié nada.');
  process.exit(0);
}
const fin = texto && !texto.endsWith('\n') ? '\n' : '';
const bloque = ['', '# App local (pnpm preparar-env). Secretos propios de esta PC: no se comparten ni se suben.', ...faltan.map((k) => `${k}=${valores[k]}`)];
writeFileSync(ARCHIVO, texto + fin + bloque.join('\n') + '\n');
console.log(`Agregué a .env.local: ${faltan.join(', ')} (los valores no se muestran).`);
if (!['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'].every(tiene)) {
  console.log('Faltan los datos de la base: corré scripts/crear-bases-locales.ps1 (PowerShell).');
}
