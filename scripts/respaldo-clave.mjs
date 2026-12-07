// pnpm respaldo:clave → agrega RESPALDO_CLAVE a .env.local si no está (no muestra el valor).
// Guardá una copia de esa clave FUERA de la PC (gestor de contraseñas): sin ella, ningún respaldo
// se puede abrir, y si la PC se pierde, .env.local se pierde con ella.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ARCHIVO = process.argv[2] ?? '.env.local';
const texto = existsSync(ARCHIVO) ? readFileSync(ARCHIVO, 'utf8') : '';
if (/^\s*RESPALDO_CLAVE\s*=\s*\S/m.test(texto)) {
  console.log(`${ARCHIVO} ya tiene RESPALDO_CLAVE. No cambié nada (cambiarla dejaría sin abrir los respaldos anteriores).`);
  process.exit(0);
}
const fin = texto && !texto.endsWith('\n') ? '\n' : '';
const bloque = `\n# Respaldos (pnpm respaldo:clave). Guardá una copia de esta clave fuera de la PC: sin ella no se abren.\nRESPALDO_CLAVE=${randomBytes(32).toString('base64')}\n`;
writeFileSync(ARCHIVO, texto + fin + bloque);
console.log(`Agregué RESPALDO_CLAVE a ${ARCHIVO} (el valor no se muestra). Guardá una copia en tu gestor de contraseñas.`);
