import 'server-only';
import { cache } from 'react';
import { TEMA_INICIAL, marcaDesdeFila, type Tema } from '@/dominio/tema';
import { pool } from '../db';
import * as repo from '../repos/marca';

// Tema del sitio (colores, fuentes y logo) desde la marca aplicada. Público: lo usan también el
// login y el portal, sin sesión. Solo expone lo que ya se ve en pantalla.

/** Una lectura por pedido. Si la base no responde o no hay marca aplicada, el sitio sale con la de VectixIA. */
export const temaDelSitio = cache(async (): Promise<Tema> => {
  try {
    const f = await repo.marcaAplicada(pool());
    if (!f) return TEMA_INICIAL;
    const marca = marcaDesdeFila(f);
    const fs = await repo.fuentes(pool(), [...new Set([marca.fuenteTitulos, marca.fuenteTexto])]);
    // Si una fuente no está en el catálogo, se usa la de VectixIA para ese rol.
    const conocida = new Set(fs.map((x) => x.clave));
    if (!conocida.has(marca.fuenteTitulos)) marca.fuenteTitulos = TEMA_INICIAL.marca.fuenteTitulos;
    if (!conocida.has(marca.fuenteTexto)) marca.fuenteTexto = TEMA_INICIAL.marca.fuenteTexto;
    const usadas = fs.map((x) => ({ clave: x.clave, nombre: x.nombre, regular: x.archivo_regular, semi: x.archivo_semi, negrita: x.archivo_negrita }));
    const faltan = TEMA_INICIAL.fuentes.filter((x) => (x.clave === marca.fuenteTitulos || x.clave === marca.fuenteTexto) && !conocida.has(x.clave));
    return {
      nombreComercial: f.nombre_comercial,
      eslogan: f.eslogan,
      marca,
      fuentes: [...usadas, ...faltan],
      logoPropio: f.logo_archivo !== null,
      version: `${f.manual_id}-${f.version}`,
    };
  } catch {
    return TEMA_INICIAL;
  }
});

export type Logo = 'horizontal' | 'isotipo' | 'negativo';

/** Dirección del logo. Hasta que se puedan subir logos propios, se usan los de VectixIA incluidos en public/marca. */
export function urlLogo(_t: Tema, ubicacion: Logo): string {
  return { horizontal: '/marca/logo-horizontal-transparente.png', isotipo: '/marca/logo-isotipo-transparente.png', negativo: '/marca/logo-vectixia-blanco.png' }[ubicacion];
}
