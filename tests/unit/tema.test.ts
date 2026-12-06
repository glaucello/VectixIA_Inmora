import { describe, expect, it } from 'vitest';
import { TEMA_INICIAL, cssDelTema, marcaDesdeFila } from '@/dominio/tema';

const FILA = {
  color_primario: '#1f5130',
  color_secundario: '#E0A526',
  color_fondo: '#FAFAF7',
  color_texto: '#2B2B2B',
  fuente_titulos: 'montserrat',
  fuente_texto: 'lato',
  radio_bordes: 'redondeado',
  estilo_cabecera: 'oscura',
};

describe('tema desde la marca aplicada', () => {
  it('toma la versión publicada tal cual (colores en mayúsculas)', () => {
    expect(marcaDesdeFila(FILA)).toEqual({
      colorPrimario: '#1F5130',
      colorSecundario: '#E0A526',
      colorFondo: '#FAFAF7',
      colorTexto: '#2B2B2B',
      fuenteTitulos: 'montserrat',
      fuenteTexto: 'lato',
      radioBordes: 'redondeado',
      estiloCabecera: 'oscura',
    });
  });

  it('lo que no es válido vuelve al valor de VectixIA', () => {
    const m = marcaDesdeFila({ ...FILA, color_primario: 'rojo', radio_bordes: 'ovalado', estilo_cabecera: 'x' });
    expect(m.colorPrimario).toBe(TEMA_INICIAL.marca.colorPrimario);
    expect(m.radioBordes).toBe(TEMA_INICIAL.marca.radioBordes);
    expect(m.estiloCabecera).toBe(TEMA_INICIAL.marca.estiloCabecera);
  });

  it('el CSS trae las fuentes autoalojadas y los tokens de la marca', () => {
    const css = cssDelTema(TEMA_INICIAL);
    expect(css).toContain("src:url('/fonts/Sora-Regular.ttf')");
    expect(css).toContain("--fuente-sora:'Marca Sora'");
    expect(css).toContain('--marca-primario:#142B4A');
    expect(css).not.toContain('fonts.googleapis');
  });

  it('no deja pasar nombres de archivo raros al CSS', () => {
    const css = cssDelTema({ ...TEMA_INICIAL, fuentes: [{ clave: 'x', nombre: 'X', regular: "a.ttf');}body{", semi: 'b.ttf', negrita: 'c.ttf' }] });
    expect(css).not.toContain('body{');
  });
});

describe('reglas de la identidad de marca', async () => {
  const { DATOS_VECTIXIA, normalizarColor, revisarDatos } = await import('@/dominio/marca');
  it('normaliza colores escritos a mano', () => {
    expect(normalizarColor(' 16b8d4 ')).toBe('#16B8D4');
    expect(normalizarColor('#abc')).toBe('#AABBCC');
  });
  it('la marca de VectixIA pasa la revisión; sin nombre o con fuente desconocida, no', () => {
    expect(revisarDatos(DATOS_VECTIXIA, ['sora', 'inter']).errores).toEqual([]);
    expect(revisarDatos({ ...DATOS_VECTIXIA, nombreComercial: ' ' }, ['sora', 'inter']).errores).toHaveLength(1);
    expect(revisarDatos(DATOS_VECTIXIA, ['inter']).errores).toHaveLength(1);
  });
});

describe('validación de logos', async () => {
  const { problemaDeLogo, medidasImagen } = await import('@/dominio/marca');
  const { pngDePrueba } = await import('../png');
  const { urlLogo } = await import('@/dominio/tema');
  it('lee las medidas del PNG y acepta un logo horizontal', () => {
    expect(medidasImagen(pngDePrueba(600, 150))).toEqual({ formato: 'png', ancho: 600, alto: 150 });
    expect(problemaDeLogo(pngDePrueba(600, 150), 'principal')).toBeNull();
  });
  it('rechaza lo que no es PNG/JPG, lo muy chico, lo cortado y un isotipo alargado', () => {
    expect(problemaDeLogo(Buffer.from('<svg onload="alert(1)"/>'), 'principal')).toMatch(/PNG o JPG/);
    expect(problemaDeLogo(pngDePrueba(40, 40), 'isotipo')).toMatch(/muy chico/);
    expect(problemaDeLogo(pngDePrueba(600, 150).subarray(0, 40), 'principal')).toMatch(/incompleto/);
    expect(problemaDeLogo(pngDePrueba(600, 150), 'isotipo')).toMatch(/casi cuadrado/);
    expect(problemaDeLogo(pngDePrueba(200, 200), 'isotipo')).toBeNull();
  });
  it('sin logos propios usa los de VectixIA; si falta el negativo, usa el principal propio', () => {
    const sin = { logos: { principal: null, negativo: null, isotipo: null } };
    expect(urlLogo(sin, 'horizontal')).toBe('/marca/logo-horizontal-transparente.png');
    const con = { logos: { principal: 'marca/a.png', negativo: null, isotipo: null } };
    expect(urlLogo(con, 'negativo')).toBe('/api/v1/marca/logo/principal?v=a.png');
    expect(urlLogo(con, 'isotipo')).toBe('/api/v1/marca/logo/principal?v=a.png');
  });
});
