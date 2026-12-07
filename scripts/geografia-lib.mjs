// Carga de la geografía base (Georef) en la tabla ubicaciones: provincias > partidos/departamentos >
// localidades. En CABA, las "localidades" de Georef son sus 48 barrios: se cargan como barrios dentro
// de cada comuna. Idempotente: solo agrega lo que falta (por georef_id) y no toca lo editado a mano.
// En JavaScript plano, como migrate-lib: lo usan pnpm migrate, el arranque del contenedor y las pruebas.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const CABA = '02';
const CORTOS = { '02': 'CABA', 94: 'Tierra del Fuego' };

/** "Villa Gral. Belgrano" → "villa-gral-belgrano" */
export function slug(texto) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 130) || 'sin-nombre';
}

/** @param {import('mysql2/promise').Connection} cx */
export async function cargarGeografia(cx, o = {}) {
  const archivo = o.archivo ?? path.resolve(process.cwd(), 'db/datos/georef.json');
  const log = o.log ?? console.log;
  const datos = JSON.parse(readFileSync(archivo, 'utf8'));
  const esperado = datos.provincias.length + datos.departamentos.length + datos.localidades.length;

  const [[{ n }]] = /** @type {any} */ (await cx.query('SELECT COUNT(*) AS n FROM ubicaciones WHERE georef_id IS NOT NULL'));
  if (n >= esperado) return 0;

  const [filas] = /** @type {any} */ (await cx.query('SELECT id, padre_id, slug, georef_id FROM ubicaciones'));
  const porGeoref = new Map(filas.filter((f) => f.georef_id).map((f) => [f.georef_id, f.id]));
  const slugs = new Set(filas.map((f) => `${f.padre_id ?? 0}/${f.slug}`));
  const unico = (padre, base) => {
    let s = base;
    for (let i = 2; slugs.has(`${padre ?? 0}/${s}`); i++) s = `${base}-${i}`;
    slugs.add(`${padre ?? 0}/${s}`);
    return s;
  };

  const nombreProv = new Map(datos.provincias.map(([id, nombre]) => [id, CORTOS[id] ?? nombre]));
  const deptos = new Map(datos.departamentos.map(([id, prov, nombre]) => [id, { prov, nombre }]));
  let agregadas = 0;

  // Inserta un nivel en tandas; devuelve los ids nuevos en porGeoref.
  async function nivel(lista) {
    const nuevas = lista.filter((x) => !porGeoref.has(x.georef));
    for (let i = 0; i < nuevas.length; i += 500) {
      const tanda = nuevas.slice(i, i + 500);
      const valores = [];
      const marcas = tanda.map((x) => {
        const padre = x.padreGeoref ? porGeoref.get(x.padreGeoref) : null;
        valores.push(padre ?? null, x.tipo, x.nombre.slice(0, 120), unico(padre, slug(x.nombre)), x.ruta.slice(0, 400), x.georef, `POINT(${x.lat} ${x.lon})`);
        return "(?, ?, ?, ?, ?, ?, ST_GeomFromText(?, 4326))";
      });
      const [r] = /** @type {any} */ (await cx.query(`INSERT INTO ubicaciones (padre_id, tipo, nombre, slug, ruta, georef_id, centro) VALUES ${marcas.join(', ')}`, valores));
      // Con un INSERT de varias filas, MySQL devuelve el id de la primera y los siguientes son consecutivos.
      tanda.forEach((x, k) => porGeoref.set(x.georef, r.insertId + k));
      agregadas += tanda.length;
    }
  }

  await nivel(datos.provincias.map(([id, nombre, lat, lon]) => ({ georef: id, tipo: 'provincia', nombre, ruta: nombreProv.get(id), lat, lon })));
  await nivel(
    datos.departamentos.map(([id, prov, nombre, lat, lon]) => ({ georef: id, padreGeoref: prov, tipo: 'partido', nombre, ruta: `${nombre}, ${nombreProv.get(prov)}`, lat, lon })),
  );
  await nivel(
    datos.localidades.map(([id, depto, nombre, lat, lon]) => {
      const d = deptos.get(depto);
      const caba = d?.prov === CABA;
      return {
        georef: id,
        padreGeoref: depto,
        tipo: caba ? 'barrio' : 'localidad',
        nombre,
        ruta: caba ? `${nombre}, CABA` : `${nombre}, ${d?.nombre}, ${nombreProv.get(d?.prov)}`,
        lat,
        lon,
      };
    }),
  );
  log(`Geografía: ${agregadas} ubicaciones agregadas (Georef, ${datos.actualizado}).`);
  return agregadas;
}
