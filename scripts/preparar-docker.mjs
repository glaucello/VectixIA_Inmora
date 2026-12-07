// pnpm preparar-docker → crea .env.docker para docker compose con secretos nuevos al azar.
// No pisa un archivo existente (cambiar los secretos de una base con datos la deja inaccesible).
// Uso: pnpm preparar-docker [https://dominio.com]   (por defecto http://localhost:3000)
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const ARCHIVO = '.env.docker';
if (existsSync(ARCHIVO)) {
  console.log(`${ARCHIVO} ya existe. No cambié nada (los secretos no se regeneran).`);
  process.exit(0);
}
const url = process.argv[2] ?? 'http://localhost:3000';
try {
  new URL(url);
} catch {
  console.error(`La dirección "${url}" no es válida. Ejemplo: pnpm preparar-docker https://demo.vectixia.com`);
  process.exit(1);
}
const azar = (n) => randomBytes(n).toString('base64url');
const claveBase = azar(24);

const texto = `# VectixIA Inmora en Docker (pnpm preparar-docker). Secretos de ESTA instalación: no se suben al repo.
# Si se pierden, las sesiones se cierran y los segundos factores (MFA) y la clave SMTP guardada dejan de servir.

# Dirección pública (los enlaces de los correos la usan)
APP_URL=${url}
${url.startsWith('http://') ? '# Sin HTTPS (solo para probar en esta máquina): cookies sin la marca Secure.\nCOOKIES_INSEGURAS=1\n' : ''}
# Base de datos (el contenedor mysql crea la base y el usuario la primera vez)
DB_NAME=inmora
DB_USER=inmora_app
DB_PASSWORD=${claveBase}
MYSQL_DATABASE=inmora
MYSQL_USER=inmora_app
MYSQL_PASSWORD=${claveBase}
MYSQL_ROOT_PASSWORD=${azar(24)}

# Sesiones y cifrado
JWT_ACCESS_SECRET=${azar(48)}
JWT_REFRESH_SECRET=${azar(48)}
MFA_ENCRYPTION_KEY=${randomBytes(32).toString('base64')}

# Respaldos diarios cifrados. Guardá una copia de RESPALDO_CLAVE fuera del servidor: sin ella no se abren.
RESPALDO_CLAVE=${randomBytes(32).toString('base64')}
RESPALDO_HORA=03:00
RESPALDO_CONSERVAR=14
`;
writeFileSync(ARCHIVO, texto, { mode: 0o600 });
console.log(`Creé ${ARCHIVO} para ${url} (los valores no se muestran).`);
