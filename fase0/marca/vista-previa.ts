// Genera fase0/marca/vista-previa.html: los mismos componentes con tres marcas distintas.
// node fase0/marca/vista-previa.ts
import { writeFileSync } from 'node:fs';
import { MARCA_VECTIXIA, generarTokens, cssDeTokens, type MarcaEntrada } from '../../src/dominio/tokens-marca.ts';

const MARCAS: [string, string, MarcaEntrada][] = [
  ['VectixIA Inmora (tema por defecto)', 'Tu inmobiliaria, conectada y en control.', MARCA_VECTIXIA],
  ['Inmobiliaria del Parque (ejemplo)', 'Cabecera oscura · bordes redondeados · Montserrat + Lato',
    { colorPrimario: '#1F5130', colorSecundario: '#E0A526', colorFondo: '#FAFAF7', colorTexto: '#2B2B2B', fuenteTitulos: 'montserrat', fuenteTexto: 'lato', radioBordes: 'redondeado', estiloCabecera: 'oscura' }],
  ['Bordó Propiedades (ejemplo)', 'Cabecera de color · bordes rectos · Roboto + Open Sans',
    { colorPrimario: '#7A1F2B', colorSecundario: '#C9B79C', colorFondo: '#FFFFFF', colorTexto: '#1F2937', fuenteTitulos: 'roboto', fuenteTexto: 'open-sans', radioBordes: 'recto', estiloCabecera: 'color' }],
];

// Fuentes del catálogo servidas desde Google Fonts SOLO para esta vista previa local.
// En el producto van autoalojadas (public/fonts), como en el CRM.
const FUENTES = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Sora:wght@600;700&family=Montserrat:wght@600;700&family=Lato:wght@400;700&family=Roboto:wght@400;600;700&family=Open+Sans:wght@400;600;700&display=swap">
<style>:root{--fuente-inter:'Inter';--fuente-sora:'Sora';--fuente-montserrat:'Montserrat';--fuente-lato:'Lato';--fuente-roboto:'Roboto';--fuente-open-sans:'Open Sans'}</style>`;

// Componentes: solo consumen tokens (ningún color ni fuente fijos).
const CSS = `
body{margin:0;background:#E5E7EB;font-family:Arial,sans-serif;padding:24px}
h1.doc{font:700 20px Arial;margin:0 0 4px} p.doc{margin:0 0 20px;color:#444;font:14px Arial}
.marca{background:var(--marca-fondo);color:var(--marca-texto);font:var(--peso-normal) var(--fs-base)/var(--lh-texto) var(--marca-fuente-texto);margin-bottom:28px;border-radius:6px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.15)}
.cab{display:flex;align-items:center;gap:var(--esp-6);padding:0 var(--esp-6);min-height:64px;background:var(--marca-cabecera-fondo);color:var(--marca-cabecera-texto);border-bottom:1px solid var(--marca-borde)}
.cab b{font:var(--peso-negrita) var(--fs-2xl) var(--marca-fuente-titulos)} .cab nav{display:flex;gap:var(--esp-4);margin-left:auto;font-weight:var(--peso-semi)}
.cab small{opacity:.9}
.cuerpo{display:grid;grid-template-columns:1.1fr 1fr 1fr;gap:var(--esp-6);padding:var(--esp-6)}
h2{font:var(--peso-negrita) var(--fs-xl)/var(--lh-titulo) var(--marca-fuente-titulos);color:var(--marca-titulo);margin:0 0 var(--esp-3)}
.tarjeta{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);box-shadow:var(--marca-sombra-1);overflow:hidden}
.foto{height:96px;background:linear-gradient(135deg,var(--marca-primario-suave),var(--marca-secundario-suave));position:relative}
.foto .chip{position:absolute;left:var(--esp-3);top:var(--esp-3)}
.tarjeta .info{padding:var(--esp-4)} .precio{font:var(--peso-negrita) var(--fs-2xl) var(--marca-fuente-titulos);color:var(--marca-titulo)}
.suave{color:var(--marca-texto-suave);font-size:var(--fs-md)}
.chip{display:inline-flex;align-items:center;gap:4px;padding:2px 10px;border-radius:var(--radio-pildora);font-size:var(--fs-sm);font-weight:var(--peso-semi);background:var(--marca-secundario);color:var(--marca-sobre-secundario)}
.btns{display:flex;gap:var(--esp-2);flex-wrap:wrap;margin-top:var(--esp-3)}
.btn{min-height:var(--tactil-min);padding:0 var(--esp-4);border-radius:var(--radio-md);font:var(--peso-semi) var(--fs-base) var(--marca-fuente-texto);border:1px solid transparent;cursor:pointer}
.btn.p{background:var(--marca-primario);color:var(--marca-sobre-primario)} .btn.p:hover{background:var(--marca-primario-hover)}
.btn.s{background:var(--marca-superficie);color:var(--marca-primario);border-color:var(--marca-borde-campo)}
.btn.foco{outline:3px solid var(--marca-foco);outline-offset:2px}
label{display:block;font-size:var(--fs-md);font-weight:var(--peso-semi);margin:var(--esp-3) 0 var(--esp-1)}
input{width:100%;box-sizing:border-box;min-height:var(--tactil-min);padding:0 var(--esp-3);border:1px solid var(--marca-borde-campo);border-radius:var(--radio-sm);font:inherit;color:var(--marca-texto);background:var(--marca-superficie)}
a{color:var(--marca-enlace)} .acento{color:var(--marca-secundario-texto);font-weight:var(--peso-semi)}
.kanban{background:var(--marca-columna);border-radius:var(--radio-lg);padding:var(--esp-3)}
.kanban h3{font:var(--peso-semi) var(--fs-md) var(--marca-fuente-titulos);color:var(--marca-titulo);margin:0 0 var(--esp-2);display:flex;justify-content:space-between}
.op{background:var(--marca-superficie);border-radius:var(--radio-md);padding:var(--esp-3);margin-bottom:var(--esp-2);box-shadow:inset 0 3px 0 var(--marca-secundario);font-size:var(--fs-md)}
.op.sel{background:var(--marca-primario-suave);color:var(--marca-primario)}
.estado{display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-sm);font-weight:var(--peso-semi);padding:1px 8px;border-radius:var(--radio-sm)}
.estado.ok{background:var(--estado-exito-suave);color:var(--estado-exito)} .estado.err{background:var(--estado-error-suave);color:var(--estado-error)}
.estado.av{background:var(--estado-aviso-suave);color:var(--estado-aviso)} .estado.inf{background:var(--estado-info-suave);color:var(--estado-info)}
.mapa{height:110px;border-radius:var(--radio-md);background:#E9EEF2;position:relative;border:1px solid var(--marca-borde)}
.pin{position:absolute;width:14px;height:14px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--mapa-pin);border:2px solid #fff}
.pin.act{background:var(--mapa-pin-activo);width:18px;height:18px}
.cl{position:absolute;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--mapa-cluster);color:var(--mapa-cluster-texto);font-weight:700;font-size:13px;box-shadow:0 0 0 4px var(--mapa-cluster-anillo)}
`;

const COMPONENTES = `
<div class="cuerpo">
  <div>
    <h2>Portal · ficha en la grilla</h2>
    <div class="tarjeta"><div class="foto"><span class="chip">★ Destacada</span></div>
      <div class="info"><div class="precio">USD 128.000</div><div>Departamento 3 ambientes · La Plata</div>
      <div class="suave">72 m² · 2 dormitorios · 1 baño · cochera</div>
      <div class="btns"><button class="btn p">Consultar</button><button class="btn s">♡ Guardar</button><button class="btn s foco">Foco del teclado</button></div></div></div>
    <label>Buscar por barrio</label><input value="City Bell" readonly>
    <p>Texto con <a href="#">enlace</a> y un <span class="acento">detalle en color secundario</span>.</p>
  </div>
  <div>
    <h2>Backoffice · embudo</h2>
    <div class="kanban"><h3>Visita programada <span>3</span></h3>
      <div class="op"><b>Laura M.</b> · Compra · USD 120k<br><span class="estado ok">✓ Confirmada</span></div>
      <div class="op sel"><b>Diego R.</b> · Alquiler · seleccionada<br><span class="estado av">! SLA vence en 15 min</span></div>
      <div class="op"><b>Ana P.</b> · Compra<br><span class="estado err">✕ Llave sin devolver</span> <span class="estado inf">i Nuevo</span></div>
    </div>
  </div>
  <div>
    <h2>Mapa</h2>
    <div class="mapa"><span class="pin" style="left:30px;top:30px"></span><span class="pin act" style="left:90px;top:56px"></span><span class="pin" style="left:150px;top:24px"></span><span class="cl" style="left:200px;top:52px">24</span></div>
    <p class="suave">Pines con el primario; el activo y el anillo del clúster con el secundario.</p>
  </div>
</div>`;

let html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>VectixIA Inmora · Tokens de marca</title>${FUENTES}<style>${CSS}</style></head><body>
<h1 class="doc">VectixIA Inmora · Tokens de marca (Fase 0)</h1>
<p class="doc">Los mismos componentes, sin un solo color ni fuente fijos, con tres marcas. Generado desde src/dominio/tokens-marca.ts.</p>`;
MARCAS.forEach(([nombre, sub, m], i) => {
  const css = cssDeTokens(generarTokens(m)).replace(':root', `#m${i}`);
  html += `<style>${css}</style><section class="marca" id="m${i}"><header class="cab"><b>${nombre}</b><small>${sub}</small><nav><span>Comprar</span><span>Alquilar</span><span>Tasá tu propiedad</span></nav></header>${COMPONENTES}</section>`;
});
html += '</body></html>';
writeFileSync(new URL('./vista-previa.html', import.meta.url), html);
console.log('vista-previa.html generado');
