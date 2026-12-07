// node scripts/actualizar-georef.mjs → baja de Georef (datos.gob.ar) provincias, departamentos/partidos
// y localidades, y guarda una copia compacta en db/datos/georef.json. Esa copia va al repositorio:
// la carga en cada instalación no depende de que la API esté en línea. Correrlo solo para actualizar.
// Datos: Servicio de Normalización de Datos Geográficos de Argentina (Georef), licencia CC BY 4.0.
import { writeFileSync } from 'node:fs';

const BASE = 'https://infra.datos.gob.ar/georef';
const bajar = async (n) => {
  const r = await fetch(`${BASE}/${n}.json`);
  if (!r.ok) throw new Error(`Georef ${n}: HTTP ${r.status}`);
  return (await r.json())[n];
};
const c = (x) => Math.round(x * 1e5) / 1e5;

const [provincias, departamentos, localidades] = await Promise.all(['provincias', 'departamentos', 'localidades'].map(bajar));
const datos = {
  fuente: 'Georef (datos.gob.ar), CC BY 4.0',
  actualizado: new Date().toISOString().slice(0, 10),
  // [id, nombre, lat, lon]
  provincias: provincias.map((p) => [p.id, p.nombre, c(p.centroide.lat), c(p.centroide.lon)]),
  // [id, provincia_id, nombre, lat, lon]
  departamentos: departamentos.map((d) => [d.id, d.provincia.id, d.nombre, c(d.centroide.lat), c(d.centroide.lon)]),
  // [id, departamento_id, nombre, lat, lon]
  localidades: localidades.filter((l) => l.departamento?.id).map((l) => [l.id, l.departamento.id, l.nombre, c(l.centroide.lat), c(l.centroide.lon)]),
};
for (const k of ['provincias', 'departamentos', 'localidades']) datos[k].sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync('db/datos/georef.json', JSON.stringify(datos));
console.log(`Georef: ${datos.provincias.length} provincias, ${datos.departamentos.length} departamentos, ${datos.localidades.length} localidades.`);
