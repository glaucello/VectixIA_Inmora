// Tokens de marca (O-14): contraste AA con tres marcas distintas, rechazos y respaldo.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { MARCA_VECTIXIA, ESTADOS, contraste, generarTokens, revisarMarca, cssDeTokens, tokensExternos, type MarcaEntrada } from '@/dominio/tokens-marca';

const BLANCO = '#FFFFFF';

// Dos marcas de ejemplo de inmobiliarias ficticias, bien distintas a la de VectixIA.
const VERDE: MarcaEntrada = { colorPrimario: '#1F5130', colorSecundario: '#E0A526', colorFondo: '#FAFAF7', colorTexto: '#2B2B2B', fuenteTitulos: 'montserrat', fuenteTexto: 'lato', radioBordes: 'redondeado', estiloCabecera: 'oscura' };
const BORDO: MarcaEntrada = { colorPrimario: '#7A1F2B', colorSecundario: '#C9B79C', colorFondo: '#FFFFFF', colorTexto: '#1F2937', fuenteTitulos: 'roboto', fuenteTexto: 'open-sans', radioBordes: 'recto', estiloCabecera: 'color' };
const MARCAS = { VectixIA: MARCA_VECTIXIA, Verde: VERDE, Bordo: BORDO };

test('la marca de VectixIA pasa la revisión y avisa por el cian (como en el CRM v3)', () => {
  const r = revisarMarca(MARCA_VECTIXIA);
  assert.deepEqual(r.errores, []);
  assert.equal(r.avisos.length, 1);
  assert.match(r.avisos[0]!, /secundario/);
});

for (const [nombre, m] of Object.entries(MARCAS)) {
  test(`${nombre}: todos los pares de texto cumplen AA y los gráficos 3:1`, () => {
    assert.deepEqual(revisarMarca(m).errores, []);
    const t = generarTokens(m);
    const pares: [string, string, string, number][] = [
      ['texto/fondo', t['--marca-texto']!, t['--marca-fondo']!, 4.5],
      ['texto/superficie', t['--marca-texto']!, BLANCO, 4.5],
      ['texto suave/superficie', t['--marca-texto-suave']!, BLANCO, 4.5],
      ['título/fondo', t['--marca-titulo']!, t['--marca-fondo']!, 4.5],
      ['botón primario', t['--marca-sobre-primario']!, t['--marca-primario']!, 4.5],
      ['botón primario hover', t['--marca-sobre-primario']!, t['--marca-primario-hover']!, 4.5],
      ['botón secundario', t['--marca-sobre-secundario']!, t['--marca-secundario']!, 4.5],
      ['secundario como texto', t['--marca-secundario-texto']!, BLANCO, 4.5],
      ['seleccionado (primario sobre suave)', t['--marca-primario']!, t['--marca-primario-suave']!, 4.5],
      ['cabecera', t['--marca-cabecera-texto']!, t['--marca-cabecera-fondo']!, 4.5],
      ['número del clúster', t['--mapa-cluster-texto']!, t['--mapa-cluster']!, 4.5],
      ['borde de campo', t['--marca-borde-campo']!, BLANCO, 3],
      ['anillo de foco', t['--marca-foco']!, t['--marca-fondo']!, 3],
      ['pin activo', t['--mapa-pin-activo']!, BLANCO, 3],
    ];
    for (const [que, a, b, min] of pares) {
      assert.ok(contraste(a, b) >= min, `${nombre} · ${que}: ${a} sobre ${b} da ${contraste(a, b).toFixed(2)}:1 (mínimo ${min})`);
    }
  });
}

test('los colores de estado son AA sobre blanco y sobre su fondo suave', () => {
  const t = generarTokens(MARCA_VECTIXIA);
  for (const k of Object.keys(ESTADOS)) {
    assert.ok(contraste(t[`--estado-${k}`]!, BLANCO) >= 4.5, k);
    assert.ok(contraste(t[`--estado-${k}`]!, t[`--estado-${k}-suave`]!) >= 4.5, `${k} suave`);
  }
});

test('un primario claro se rechaza y los tokens vuelven al tema de VectixIA', () => {
  const mala = { ...MARCA_VECTIXIA, colorPrimario: '#16B8D4' };
  assert.match(revisarMarca(mala).errores.join(' '), /primario/);
  assert.equal(generarTokens(mala)['--marca-primario'], '#142B4A');
});

test('un fondo oscuro se rechaza (la v1 no tiene tema oscuro)', () => {
  assert.match(revisarMarca({ ...MARCA_VECTIXIA, colorFondo: '#111827' }).errores.join(' '), /fondo/);
});

test('formato de color inválido', () => {
  assert.match(revisarMarca({ ...MARCA_VECTIXIA, colorTexto: 'azul' }).errores[0]!, /#RRGGBB/);
});

test('radios según el estilo y fuentes por variable', () => {
  assert.equal(generarTokens(VERDE)['--radio-md'], '16px');
  assert.equal(generarTokens(BORDO)['--radio-md'], '2px');
  assert.equal(generarTokens(MARCA_VECTIXIA)['--radio-md'], '8px');
  assert.match(generarTokens(VERDE)['--marca-fuente-titulos']!, /--fuente-montserrat/);
});

test('cabecera oscura usa logo negativo; CSS y valores externos', () => {
  const t = generarTokens(VERDE);
  assert.equal(t['--marca-cabecera-fondo'], VERDE.colorPrimario);
  assert.equal(t['--marca-cabecera-logo'], 'negativo');
  const css = cssDeTokens(t);
  assert.ok(css.startsWith(':root{') && css.includes('--marca-primario:#1F5130'));
  assert.equal(tokensExternos(t).pwa.theme_color, '#1F5130');
});
