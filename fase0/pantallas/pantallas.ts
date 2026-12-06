// VectixIA Inmora · Bocetos navegables de la Fase 0.
// Genera fase0/pantallas/pantallas.html: 8 pantallas clave, con selector de marca (los tokens de fase0/marca).
// node fase0/pantallas/pantallas.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { MARCA_VECTIXIA, generarTokens, cssDeTokens, type MarcaEntrada } from '../marca/tokens.ts';

const MARCAS: Record<string, [string, MarcaEntrada]> = {
  vectixia: ['VectixIA Inmora', MARCA_VECTIXIA],
  parque: ['Inmobiliaria del Parque', { colorPrimario: '#1F5130', colorSecundario: '#E0A526', colorFondo: '#FAFAF7', colorTexto: '#2B2B2B', fuenteTitulos: 'montserrat', fuenteTexto: 'lato', radioBordes: 'redondeado', estiloCabecera: 'oscura' }],
  bordo: ['Bordó Propiedades', { colorPrimario: '#7A1F2B', colorSecundario: '#C9B79C', colorFondo: '#FFFFFF', colorTexto: '#1F2937', fuenteTitulos: 'roboto', fuenteTexto: 'open-sans', radioBordes: 'recto', estiloCabecera: 'color' }],
};

// Logos del Manual de Marca de VectixIA (copiados de CRM v3 y del sitio), embebidos para que el HTML abra solo.
const logo = (f: string) => 'data:image/png;base64,' + readFileSync(new URL(`./marca/${f}`, import.meta.url)).toString('base64');
const LOGO_COLOR = logo('logo-horizontal-transparente.png');
const LOGO_BLANCO = logo('logo-vectixia-blanco.png');

const tokensCss = Object.entries(MARCAS)
  .map(([k, [, m]]) => cssDeTokens(generarTokens(m)).replace(':root', `body[data-marca="${k}"]`))
  .join('\n');

// ---------- Datos de ejemplo (ficticios) ----------
const PROPS = [
  { cod: 'LP-0142', tit: 'Departamento 3 ambientes con balcón', zona: 'La Plata · Centro', precio: 'USD 128.000', op: 'Venta', m2: 72, amb: 3, dor: 2, ban: 1, coch: 1, est: 'Activa', x: 32, y: 40, dest: true },
  { cod: 'CB-0087', tit: 'Casa con jardín y pileta', zona: 'City Bell', precio: 'USD 245.000', op: 'Venta', m2: 180, amb: 5, dor: 3, ban: 2, coch: 2, est: 'Reservada', x: 18, y: 18 },
  { cod: 'LP-0156', tit: 'Monoambiente a estrenar', zona: 'La Plata · Plaza Moreno', precio: '$ 420.000 / mes', op: 'Alquiler', m2: 34, amb: 1, dor: 0, ban: 1, coch: 0, est: 'Activa', x: 46, y: 52 },
  { cod: 'GO-0021', tit: 'PH 4 ambientes reciclado', zona: 'Gonnet', precio: 'USD 159.000', op: 'Venta', m2: 110, amb: 4, dor: 3, ban: 2, coch: 0, est: 'Activa', x: 26, y: 28 },
  { cod: 'LP-0160', tit: 'Oficina con cochera', zona: 'La Plata · Tribunales', precio: '$ 690.000 / mes', op: 'Alquiler', m2: 58, amb: 2, dor: 0, ban: 1, coch: 1, est: 'Pendiente de revisión', x: 52, y: 44 },
  { cod: 'TO-0009', tit: 'Lote 600 m² en barrio cerrado', zona: 'Tolosa', precio: 'USD 62.000', op: 'Venta', m2: 600, amb: 0, dor: 0, ban: 0, coch: 0, est: 'Activa', x: 40, y: 22 },
];

const foto = (i: number, h = 140) => `<div class="foto" style="height:${h}px;--v:${(i * 37) % 100}"></div>`;
const ICON: Record<string, string> = { ok: '✓', av: '!', err: '✕', inf: 'i' };
const chipEstado = (e: string) => {
  const t = e === 'Activa' ? 'ok' : e === 'Reservada' ? 'inf' : e.startsWith('Pendiente') ? 'av' : 'err';
  return `<span class="estado ${t}">${ICON[t]} ${e}</span>`;
};
const tarjeta = (p: (typeof PROPS)[number], i: number) => `
  <article class="tarjeta">${foto(i)}<div class="info">
    <div class="fila"><span class="chip">${p.op}</span>${p.dest ? '<span class="chip alt">★ Destacada</span>' : ''}</div>
    <div class="precio">${p.precio}</div><div class="tit">${p.tit}</div><div class="suave">${p.zona}</div>
    <div class="suave">${p.m2} m² · ${p.amb ? p.amb + ' amb.' : 'lote'}${p.dor ? ' · ' + p.dor + ' dorm.' : ''}${p.coch ? ' · cochera' : ''}</div>
  </div></article>`;

const mapa = (h: number, activo = -1) => `
  <div class="mapa" style="height:${h}px"><svg viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 20 L100 35 M0 50 L100 60 M20 0 L35 70 M60 0 L70 70 M0 5 L100 5" class="calle"/><path d="M75 10 Q85 30 95 25 L95 0 L75 0Z" class="verde"/></svg>
    ${PROPS.map((p, i) => `<span class="pin${i === activo ? ' act' : ''}" style="left:${p.x}%;top:${p.y}%" title="${p.cod}"></span>`).join('')}
    <span class="cl" style="left:72%;top:58%">24</span><span class="cl" style="left:84%;top:40%">9</span>
    <div class="mapa-ctrl"><button>＋</button><button>－</button><button title="Dibujar zona">✎ Dibujar zona</button></div>
  </div>`;

const cabeceraPortal = `
  <header class="cab"><span class="logo" data-nombre></span>
    <nav><a>Comprar</a><a>Alquilar</a><a>Emprendimientos</a><a>Tasá tu propiedad</a></nav>
    <div class="cab-der"><a>♡ Favoritos</a><button class="btn s chico">Ingresar</button></div></header>`;

const pie = `<footer class="pie"><div><b data-nombre></b><br>Calle 7 n.º 1234, La Plata · (221) 555-0000<br>Mat. CMCPBA 0000 · Responsable: Corredor de ejemplo</div>
  <div class="suave">Política de privacidad · Términos · <span class="desarrollado">Desarrollado por VectixIA Inmora</span></div></footer>`;

// ---------- Pantallas ----------
const P: [string, string, string][] = [];

P.push(['inicio', '1 · Portal: inicio', `
  ${cabeceraPortal}
  <section class="hero"><div class="hero-txt"><h1>Encontrá tu próximo hogar en La Plata y alrededores</h1>
    <p>Propiedades verificadas por nuestro equipo, con fotos reales y respuesta en el día.</p></div>
    <form class="buscador" onsubmit="return false">
      <div class="seg"><button class="on">Comprar</button><button>Alquilar</button><button>Temporario</button></div>
      <div class="campos"><label>Ubicación<input value="La Plata, City Bell, Gonnet…"></label>
      <label>Tipo<select><option>Departamento</option></select></label><label>Precio hasta<input value="USD 150.000"></label>
      <button class="btn p grande" onclick="ir('resultados')">Buscar</button></div></form></section>
  <section class="bloque"><div class="fila-tit"><h2>Destacadas</h2><a>Ver todas →</a></div>
    <div class="grilla g3">${PROPS.slice(0, 3).map(tarjeta).join('')}</div></section>
  <section class="bloque banda"><div><h2>¿Querés vender o alquilar tu propiedad?</h2><p>Pedí una tasación sin cargo. Te respondemos en 24 horas.</p></div><button class="btn p grande">Pedir tasación</button></section>
  ${pie}`]);

P.push(['resultados', '2 · Portal: resultados con mapa', `
  ${cabeceraPortal}
  <div class="barra-filtros"><span class="filtro on">Venta ✕</span><span class="filtro on">La Plata y alrededores ✕</span><span class="filtro">Tipo</span><span class="filtro">Precio</span><span class="filtro">Ambientes</span><span class="filtro">Más filtros</span>
    <span class="der"><span class="suave">128 propiedades</span><select><option>Más recientes</option></select><button class="btn s chico">🔔 Crear alerta</button></span></div>
  <div class="lista-mapa"><div class="grilla g2">${PROPS.map(tarjeta).join('')}</div>${mapa(620, 0)}</div>`]);

P.push(['ficha', '3 · Portal: ficha de la propiedad', `
  ${cabeceraPortal}
  <div class="ficha"><div class="miga suave">Inicio › Venta › La Plata › Centro › LP-0142</div>
    <div class="galeria">${foto(1, 330)}<div class="mini">${foto(2, 160)}${foto(3, 160)}</div></div>
    <div class="ficha-cols"><div>
      <div class="fila"><span class="chip">Venta</span><span class="estado ok">✓ Apto crédito</span><span class="suave">Código LP-0142</span></div>
      <h1>Departamento 3 ambientes con balcón</h1><div class="suave">La Plata · Centro (ubicación aproximada)</div>
      <div class="datos"><div><b>72 m²</b><span>totales</span></div><div><b>65 m²</b><span>cubiertos</span></div><div><b>3</b><span>ambientes</span></div><div><b>2</b><span>dormitorios</span></div><div><b>1</b><span>baño</span></div><div><b>1</b><span>cochera</span></div></div>
      <h2>Descripción</h2><p>Luminoso, al frente, con balcón corrido y vista abierta. Cocina integrada, placares en ambos dormitorios y cochera cubierta. A dos cuadras de Plaza San Martín.</p>
      <h2>Ubicación</h2>${mapa(220, 0)}<p class="suave">Mostramos un área aproximada para cuidar la privacidad del propietario.</p>
      <h2>Cerca de la propiedad</h2><div class="fila"><span class="chip suave-chip">🏫 3 escuelas</span><span class="chip suave-chip">🚌 5 líneas de colectivo</span><span class="chip suave-chip">🌳 Plaza a 200 m</span></div>
    </div>
    <aside class="caja-contacto"><div class="precio">USD 128.000</div><div class="suave">Expensas $ 95.000</div>
      <button class="btn wa grande">WhatsApp</button><button class="btn p grande">Consultar</button><button class="btn s grande">Agendar visita</button>
      <div class="fila"><button class="btn s chico">♡ Guardar</button><button class="btn s chico">⇄ Comparar</button><button class="btn s chico">⬇ Ficha PDF</button></div>
      <hr><div class="suave">Te atiende <b>María G.</b>, agente de la propiedad. Suele responder en menos de 1 hora.</div></aside></div></div>
  ${pie}`]);

const lateral = (activo: string) => `
  <aside class="lateral"><span class="logo" data-nombre></span>
    <nav>${[['panel', '▦ Panel'], ['inventario', '⌂ Propiedades'], ['demanda', '◧ Embudo de demanda'], ['captacion', '◨ Embudo de captación'], ['agenda', '◷ Agenda'], ['personas', '☺ Personas'], ['marca', '◐ Identidad de marca']]
      .map(([k, t]) => `<a class="${k === activo ? 'on' : ''}" onclick="ir('${k}')">${t}</a>`).join('')}</nav>
    <div class="usr suave">María G. · Agente<br><a>Salir</a></div></aside>`;

P.push(['inventario', '4 · Backoffice: propiedades', `
  <div class="app">${lateral('inventario')}<main>
    <div class="fila-tit"><h1>Propiedades</h1><div class="fila"><button class="btn s">⇪ Importar Excel/CSV</button><button class="btn p">＋ Nueva propiedad</button></div></div>
    <div class="barra-filtros"><input placeholder="Buscar por código, dirección o propietario"><span class="filtro">Estado</span><span class="filtro">Operación</span><span class="filtro">Agente</span><span class="filtro on">Autorización por vencer ✕</span></div>
    <table class="tabla"><thead><tr><th>Propiedad</th><th>Operación</th><th>Precio</th><th>Estado</th><th>Llave</th><th>Autorización</th><th>Consultas 30 d</th></tr></thead><tbody>
    ${PROPS.map((p, i) => `<tr><td><div class="prop-celda">${foto(i, 40)}<div><b>${p.cod}</b><br><span class="suave">${p.tit}</span></div></div></td><td>${p.op}</td><td>${p.precio}</td><td>${chipEstado(p.est)}</td>
      <td>${i === 1 ? '<span class="estado err">✕ Retirada hace 3 días</span>' : i === 3 ? '<span class="suave">Juan P. (vuelve 18 h)</span>' : '<span class="suave">En oficina</span>'}</td>
      <td>${i === 0 ? '<span class="estado av">! Vence en 12 días</span>' : '<span class="suave">15/04/2027</span>'}</td><td>${[14, 6, 22, 9, 0, 3][i]}</td></tr>`).join('')}
    </tbody></table></main></div>`]);

const tarjetaOp = (n: string, d: string, extra = '', sel = false) => `<div class="op${sel ? ' sel' : ''}"><b>${n}</b><div class="suave">${d}</div>${extra}</div>`;
const kanban = (cols: [string, string[]][]) => `<div class="kanban">${cols.map(([t, ops]) => `<section class="col"><h3>${t}<span>${ops.length}</span></h3>${ops.join('')}</section>`).join('')}</div>`;

P.push(['demanda', '5 · Backoffice: embudo de demanda', `
  <div class="app">${lateral('demanda')}<main>
    <div class="fila-tit"><h1>Embudo de demanda</h1><div class="fila"><span class="filtro">Mis oportunidades</span><span class="filtro">Venta y alquiler</span><button class="btn p">＋ Oportunidad</button></div></div>
    ${kanban([
      ['Nuevo', [tarjetaOp('Diego R.', 'Alquiler · 2 amb. · hasta $ 450.000', '<span class="estado av">! SLA: responder en 15 min</span>', true), tarjetaOp('Sofía L.', 'Compra · consulta por LP-0142', '<span class="estado err">✕ SLA vencido hace 20 min</span>')]],
      ['Contactado', [tarjetaOp('Laura M.', 'Compra · 3 amb. · USD 130k', '<span class="suave">WhatsApp · hace 2 h</span>')]],
      ['Calificado', [tarjetaOp('Pablo T.', 'Compra · casa · City Bell', '<span class="estado inf">i 4 propiedades enviadas · 2 le interesan</span>')]],
      ['Visita programada', [tarjetaOp('Ana P.', 'LP-0142 · mañana 10:00', '<span class="estado ok">✓ Confirmada</span>')]],
      ['Visita realizada', [tarjetaOp('Carlos V.', 'GO-0021 · ayer', '<span class="suave">Devolución: le gustó, consulta financiación</span>')]],
      ['Oferta / reserva', [tarjetaOp('Familia Q.', 'CB-0087 · ofertó USD 235k', '<span class="estado inf">i Esperando al propietario</span>')]],
    ])}</main></div>`]);

P.push(['captacion', '6 · Backoffice: embudo de captación', `
  <div class="app">${lateral('captacion')}<main>
    <div class="fila-tit"><h1>Embudo de captación</h1><div class="fila"><span class="filtro">Todas las sucursales</span><button class="btn p">＋ Propietario</button></div></div>
    ${kanban([
      ['Contacto', [tarjetaOp('Roberto S.', 'Casa · Villa Elisa · quiere vender', '<span class="suave">Formulario "Tasá tu propiedad"</span>')]],
      ['Tasación agendada', [tarjetaOp('Marta F.', 'Depto · La Plata · jueves 16:00', '<span class="estado ok">✓ Confirmada</span>')]],
      ['Tasada', [tarjetaOp('Hugo D.', 'PH · Gonnet', '<span class="estado inf">i ACM: USD 150–162k · sugerido 158k</span>', true)]],
      ['Autorización firmada', [tarjetaOp('Elena B.', 'Lote · Tolosa · exclusiva 180 días', '<span class="estado av">! Faltan fotos para publicar</span>')]],
      ['Publicada', [tarjetaOp('Jorge N.', 'LP-0156 · publicada hace 5 días', '<span class="suave">320 vistas · 6 consultas</span>')]],
    ])}</main></div>`]);

P.push(['marca', '7 · Backoffice: identidad de marca', `
  <div class="app">${lateral('marca')}<main>
    <div class="fila-tit"><h1>Identidad de marca</h1><div class="fila"><span class="estado inf">i Borrador sin publicar</span><button class="btn s">Ver historial</button><button class="btn p">Publicar</button></div></div>
    <div class="marca-cols"><div class="panel">
      <h2>Logos</h2><div class="logos"><div class="logo-caja">Logo principal<br><span class="suave">PNG transparente</span></div><div class="logo-caja oscuro">Logo negativo</div><div class="logo-caja">Isotipo</div></div>
      <h2>Colores</h2><div class="colores">
        <label><span class="muestra" style="background:var(--marca-primario)"></span>Primario<input class="hex" data-hex="--marca-primario"></label>
        <label><span class="muestra" style="background:var(--marca-secundario)"></span>Secundario<input class="hex" data-hex="--marca-secundario"></label>
        <label><span class="muestra" style="background:var(--marca-fondo)"></span>Fondo<input class="hex" data-hex="--marca-fondo"></label>
        <label><span class="muestra" style="background:var(--marca-texto)"></span>Texto<input class="hex" data-hex="--marca-texto"></label></div>
      <p class="estado av" id="aviso-contraste">! Secundario: contraste bajo sobre blanco. Se usa en franjas; para textos el sistema usa una versión más oscura.</p>
      <h2>Tipografía y estilo</h2><div class="campos2"><label>Títulos<select><option>Sora</option><option>Montserrat</option><option>Roboto</option></select></label><label>Texto<select><option>Inter</option><option>Lato</option><option>Open Sans</option></select></label>
        <label>Bordes<select><option>Suaves</option><option>Rectos</option><option>Redondeados</option></select></label><label>Cabecera<select><option>Clara</option><option>Oscura</option><option>De color</option></select></label></div>
      <h2>Fotos y documentos</h2><label class="check"><input type="checkbox" checked> Marca de agua en las fotos (abajo a la derecha, 40 %)</label><label class="check"><input type="checkbox" checked> Mostrar "Desarrollado por VectixIA Inmora" en el pie</label>
    </div>
    <div class="panel"><h2>Vista previa</h2><div class="seg"><button class="on">Portal</button><button>Backoffice</button><button>PDF</button></div>
      <div class="preview">${cabeceraPortal}<div class="bloque"><div class="grilla g2">${PROPS.slice(0, 2).map(tarjeta).join('')}</div></div></div></div></div>
  </main></div>`]);

P.push(['pwa', '8 · App del agente (celular)', `
  <div class="pwa-escena">
    <div class="telefono"><div class="tel-cab"><span class="logo" data-nombre></span><span>☰</span></div>
      <div class="tel-cuerpo"><h2>Hoy · sábado 6</h2>
        <div class="op sel"><b>10:00 · Visita LP-0142</b><div class="suave">Ana P. · Calle 7 n.º 1234, 4.º B</div><div class="fila"><span class="estado ok">✓ Confirmada</span><span class="suave">🔑 Llave retirada</span></div></div>
        <div class="op"><b>12:30 · Tasación</b><div class="suave">Marta F. · Depto en La Plata</div></div>
        <div class="op"><b>16:00 · Visita GO-0021</b><div class="suave">Carlos V.</div></div>
        <div class="tel-acciones"><button class="btn p grande">📷 Sacar fotos</button><button class="btn s grande">Cómo llegar</button></div></div>
      <nav class="tel-nav"><a class="on">Agenda</a><a>Propiedades</a><a>Leads</a><a>Más</a></nav></div>
    <div class="telefono"><div class="tel-cab"><span>← Devolución de la visita</span></div>
      <div class="tel-cuerpo"><h2>LP-0142 · Ana P.</h2><label>¿Cómo le fue?</label>
        <div class="seg vert"><button>😀 Le encantó</button><button class="on">🙂 Le gustó, tiene dudas</button><button>😐 No es lo que busca</button></div>
        <label>Comentario para el equipo</label><textarea>Le preocupa el ruido de la avenida. Quiere ver otra opción al contrafrente.</textarea>
        <label>Texto para el propietario (opcional)</label><textarea>La visita fue positiva; la interesada evalúa la propuesta.</textarea>
        <label class="check"><input type="checkbox" checked> Devolver la llave a la oficina</label>
        <button class="btn p grande">Guardar devolución</button></div></div>
  </div>`]);

// ---------- Estilos (solo tokens) ----------
const CSS = `
*{box-sizing:border-box}body{margin:0;background:#D1D5DB;font-family:Arial,sans-serif}
.marco{display:flex;flex-direction:column;gap:10px;padding:10px 20px;background:#111827;color:#F9FAFB;position:sticky;top:0;z-index:99;font:14px Arial}
.marco-fila{display:flex;gap:8px 16px;align-items:center;flex-wrap:wrap}.marco-logo{height:30px;display:block}.marco b{font-size:15px;font-weight:600}.marco-marca{margin:0 0 0 auto!important;color:#F9FAFB;font-weight:400!important;display:flex!important;gap:8px;align-items:center}.marco select,.marco button{font:13px Arial;padding:6px 8px;border-radius:6px;border:0;cursor:pointer}.marco button{padding:4px 7px;font-size:12px}.marco button.on{background:#16B8D4;color:#0B1220;font-weight:700}
.pantalla{display:none;background:var(--marca-fondo);color:var(--marca-texto);font:var(--peso-normal) var(--fs-base)/var(--lh-texto) var(--marca-fuente-texto);min-height:calc(100vh - 56px)}
.pantalla.on{display:block}
h1,h2,h3{font-family:var(--marca-fuente-titulos);color:var(--marca-titulo);margin:0;line-height:var(--lh-titulo)}h1{font-size:var(--fs-3xl)}h2{font-size:var(--fs-xl);margin:var(--esp-6) 0 var(--esp-3)}
a{color:var(--marca-enlace);cursor:pointer}.suave{color:var(--marca-texto-suave);font-size:var(--fs-md)}
.fila{display:flex;gap:var(--esp-2);align-items:center;flex-wrap:wrap}.fila-tit{display:flex;justify-content:space-between;align-items:center;gap:var(--esp-4);margin-bottom:var(--esp-4);flex-wrap:wrap}.fila-tit h2{margin:0}
.btn{min-height:var(--tactil-min);padding:0 var(--esp-4);border-radius:var(--radio-md);font:var(--peso-semi) var(--fs-base) var(--marca-fuente-texto);border:1px solid transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.btn.p{background:var(--marca-primario);color:var(--marca-sobre-primario)}.btn.p:hover{background:var(--marca-primario-hover)}
.btn.s{background:var(--marca-superficie);color:var(--marca-primario);border-color:var(--marca-borde-campo)}.btn.chico{min-height:36px;font-size:var(--fs-md)}.btn.grande{width:100%;min-height:48px;margin-top:var(--esp-2)}
.btn.wa{background:var(--estado-exito);color:#fff}
.btn:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid var(--marca-foco);outline-offset:2px}
input,select,textarea{min-height:var(--tactil-min);padding:0 var(--esp-3);border:1px solid var(--marca-borde-campo);border-radius:var(--radio-sm);font:inherit;color:var(--marca-texto);background:var(--marca-superficie);width:100%}textarea{min-height:80px;padding:var(--esp-2) var(--esp-3)}
label{display:block;font-size:var(--fs-md);font-weight:var(--peso-semi);margin-top:var(--esp-3)}
.chip{display:inline-flex;align-items:center;gap:4px;padding:2px 10px;border-radius:var(--radio-pildora);font-size:var(--fs-sm);font-weight:var(--peso-semi);background:var(--marca-secundario);color:var(--marca-sobre-secundario)}
.chip.alt{background:var(--marca-primario);color:var(--marca-sobre-primario)}.chip.suave-chip{background:var(--marca-primario-suave);color:var(--marca-primario)}
.estado{display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-sm);font-weight:var(--peso-semi);padding:1px 8px;border-radius:var(--radio-sm);margin-top:4px}
.estado.ok{background:var(--estado-exito-suave);color:var(--estado-exito)}.estado.err{background:var(--estado-error-suave);color:var(--estado-error)}.estado.av{background:var(--estado-aviso-suave);color:var(--estado-aviso)}.estado.inf{background:var(--estado-info-suave);color:var(--estado-info)}
.foto{background:linear-gradient(calc(var(--v) * 3.6deg),var(--marca-primario-suave),var(--marca-secundario-suave));border-radius:var(--radio-md);position:relative}
.foto::after{content:"foto";position:absolute;right:8px;bottom:6px;font-size:11px;color:var(--marca-texto-suave)}
.cab{display:flex;align-items:center;gap:var(--esp-6);padding:0 var(--esp-8);min-height:68px;background:var(--marca-cabecera-fondo);color:var(--marca-cabecera-texto);border-bottom:1px solid var(--marca-borde)}
.cab nav{display:flex;gap:var(--esp-5);font-weight:var(--peso-semi)}.cab a{color:inherit}.cab-der{margin-left:auto;display:flex;gap:var(--esp-4);align-items:center}
.logo{display:inline-flex;align-items:center}.logo img{height:40px;display:block}.lateral .logo img{height:30px}.tel-cab .logo img,.preview .logo img{height:28px}.logo::before{content:attr(data-texto);font:var(--peso-negrita) var(--fs-2xl) var(--marca-fuente-titulos)}
.hero{display:grid;grid-template-columns:1fr;gap:var(--esp-6);padding:var(--esp-16) var(--esp-8);background:linear-gradient(120deg,var(--marca-primario),var(--marca-primario-hover));color:var(--marca-sobre-primario)}
.hero h1{color:inherit;font-size:var(--fs-5xl);max-width:760px}.hero p{font-size:var(--fs-xl);max-width:640px}
.buscador{background:var(--marca-superficie);color:var(--marca-texto);border-radius:var(--radio-lg);padding:var(--esp-4);box-shadow:var(--marca-sombra-3);max-width:980px}
.campos{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:var(--esp-3);align-items:end}.campos .btn{margin:0;min-width:140px}
.seg{display:inline-flex;gap:4px;background:var(--marca-primario-suave);padding:4px;border-radius:var(--radio-md)}.seg button{border:0;background:none;padding:8px 14px;border-radius:var(--radio-sm);font:var(--peso-semi) var(--fs-md) var(--marca-fuente-texto);color:var(--marca-primario);cursor:pointer;min-height:36px}.seg button.on{background:var(--marca-superficie);box-shadow:var(--marca-sombra-1)}
.seg.vert{display:flex;flex-direction:column;width:100%}.seg.vert button{text-align:left}
.bloque{padding:var(--esp-8)}.grilla{display:grid;gap:var(--esp-5)}.g3{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:repeat(2,1fr)}
.tarjeta{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);overflow:hidden;box-shadow:var(--marca-sombra-1)}.tarjeta .foto{border-radius:0}
.info{padding:var(--esp-4);display:flex;flex-direction:column;gap:4px}.precio{font:var(--peso-negrita) var(--fs-2xl) var(--marca-fuente-titulos);color:var(--marca-titulo)}.tit{font-weight:var(--peso-semi)}
.banda{display:flex;justify-content:space-between;align-items:center;gap:var(--esp-6);background:var(--marca-secundario-suave);margin:0 var(--esp-8) var(--esp-8);border-radius:var(--radio-lg)}.banda h2{margin-top:0}.banda .btn{width:auto;padding:0 var(--esp-8)}
.pie{display:flex;justify-content:space-between;gap:var(--esp-6);padding:var(--esp-6) var(--esp-8);border-top:1px solid var(--marca-borde);background:var(--marca-superficie);font-size:var(--fs-md)}
.barra-filtros{display:flex;gap:var(--esp-2);align-items:center;flex-wrap:wrap;padding:var(--esp-3) var(--esp-8);background:var(--marca-superficie);border-bottom:1px solid var(--marca-borde)}
main .barra-filtros{padding:var(--esp-3);border:1px solid var(--marca-borde);border-radius:var(--radio-md);margin-bottom:var(--esp-4)}main .barra-filtros input{max-width:340px}
.filtro{border:1px solid var(--marca-borde-campo);border-radius:var(--radio-pildora);padding:6px 12px;font-size:var(--fs-md);cursor:pointer;background:var(--marca-superficie)}.filtro.on{background:var(--marca-primario);color:var(--marca-sobre-primario);border-color:var(--marca-primario)}
.barra-filtros .der{margin-left:auto;display:flex;gap:var(--esp-2);align-items:center}.barra-filtros select{width:auto;min-height:36px}
.lista-mapa{display:grid;grid-template-columns:1.15fr 1fr;gap:var(--esp-5);padding:var(--esp-5) var(--esp-8)}.lista-mapa .mapa{position:sticky;top:70px}
.mapa{position:relative;background:#E9EEF2;border:1px solid var(--marca-borde);border-radius:var(--radio-md);overflow:hidden}.mapa svg{position:absolute;inset:0;width:100%;height:100%}.calle{stroke:#fff;stroke-width:1.6;fill:none}.verde{fill:#D7E8D3}
.pin{position:absolute;width:18px;height:18px;border-radius:50% 50% 50% 0;transform:translate(-50%,-100%) rotate(-45deg);background:var(--mapa-pin);border:2px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.3)}.pin.act{background:var(--mapa-pin-activo);width:24px;height:24px;z-index:2}
.cl{position:absolute;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--mapa-cluster);color:var(--mapa-cluster-texto);font-weight:700;box-shadow:0 0 0 5px var(--mapa-cluster-anillo)}
.mapa-ctrl{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:6px}.mapa-ctrl button{min-height:36px;border:1px solid var(--marca-borde-campo);background:var(--marca-superficie);color:var(--marca-primario);border-radius:var(--radio-sm);font-weight:700;cursor:pointer;padding:0 10px}
.ficha{padding:var(--esp-5) var(--esp-8)}.galeria{display:grid;grid-template-columns:2fr 1fr;gap:var(--esp-2);margin:var(--esp-3) 0 var(--esp-5)}.mini{display:grid;gap:var(--esp-2)}
.ficha-cols{display:grid;grid-template-columns:1fr 340px;gap:var(--esp-8)}.ficha h1{margin:var(--esp-2) 0 4px}
.datos{display:grid;grid-template-columns:repeat(6,1fr);gap:var(--esp-2);margin:var(--esp-5) 0}.datos div{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-md);padding:var(--esp-3);text-align:center}.datos b{display:block;font-size:var(--fs-xl);color:var(--marca-titulo)}.datos span{font-size:var(--fs-sm)}
.caja-contacto{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);padding:var(--esp-5);box-shadow:var(--marca-sombra-2);align-self:start;position:sticky;top:76px}.caja-contacto .fila{margin-top:var(--esp-3)}hr{border:0;border-top:1px solid var(--marca-borde);margin:var(--esp-4) 0}
.app{display:grid;grid-template-columns:232px 1fr;min-height:calc(100vh - 56px)}
.lateral{background:var(--marca-superficie);border-right:1px solid var(--marca-borde);padding:var(--esp-5) var(--esp-3);display:flex;flex-direction:column;gap:var(--esp-5)}.lateral .logo{padding-left:var(--esp-2);color:var(--marca-primario)}
.lateral nav{display:flex;flex-direction:column;gap:4px}.lateral nav a{display:flex;align-items:center;min-height:var(--tactil-min);padding:0 var(--esp-3);border-radius:var(--radio-md);color:var(--marca-primario);text-decoration:none;font-weight:500}.lateral nav a:hover{background:var(--marca-primario-suave)}.lateral nav a.on{background:var(--marca-primario);color:var(--marca-sobre-primario)}.usr{margin-top:auto;padding-left:var(--esp-2)}
main{padding:var(--esp-6);min-width:0}
.tabla{width:100%;border-collapse:collapse;background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-md);overflow:hidden;font-size:var(--fs-md)}.tabla th{text-align:left;padding:var(--esp-3);background:var(--marca-primario-suave);color:var(--marca-primario);font-weight:var(--peso-semi)}.tabla td{padding:var(--esp-3);border-top:1px solid var(--marca-borde-suave);vertical-align:middle}
.prop-celda{display:flex;gap:var(--esp-3);align-items:center}.prop-celda .foto{width:56px;flex:none}.prop-celda .foto::after{content:""}
.kanban{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:var(--esp-3);overflow-x:auto;padding-bottom:var(--esp-2)}
.col{background:var(--marca-columna);border-radius:var(--radio-lg);padding:var(--esp-3);min-height:420px}.col h3{font-size:var(--fs-md);display:flex;justify-content:space-between;margin-bottom:var(--esp-3)}
.op{background:var(--marca-superficie);border-radius:var(--radio-md);padding:var(--esp-3);margin-bottom:var(--esp-2);box-shadow:inset 0 3px 0 var(--marca-secundario),var(--marca-sombra-1);font-size:var(--fs-md);cursor:grab}.op.sel{outline:2px solid var(--marca-primario)}
.marca-cols{display:grid;grid-template-columns:1fr 1.2fr;gap:var(--esp-6)}.panel{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);padding:var(--esp-5)}.panel h2:first-child{margin-top:0}
.logos{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--esp-3)}.logo-caja{border:2px dashed var(--marca-borde-campo);border-radius:var(--radio-md);padding:var(--esp-4);text-align:center;font-size:var(--fs-md)}.logo-caja.oscuro{background:var(--marca-primario);color:var(--marca-sobre-primario)}
.colores{display:grid;grid-template-columns:1fr 1fr;gap:var(--esp-3)}.colores label{display:grid;grid-template-columns:36px 1fr;gap:4px var(--esp-2);align-items:center}.colores input{grid-column:2}.muestra{width:36px;height:36px;border-radius:var(--radio-sm);border:1px solid var(--marca-borde-campo);grid-row:span 2}
.campos2{display:grid;grid-template-columns:1fr 1fr;gap:0 var(--esp-3)}.check{display:flex;gap:var(--esp-2);align-items:center;font-weight:400}.check input{width:20px;min-height:20px}
.preview{border:1px solid var(--marca-borde);border-radius:var(--radio-md);overflow:hidden;margin-top:var(--esp-3);background:var(--marca-fondo)}.preview .cab{padding:0 var(--esp-4)}.preview .bloque{padding:var(--esp-4)}.preview .cab nav{display:none}
.pwa-escena{display:flex;gap:var(--esp-12);justify-content:center;padding:var(--esp-8);background:#E5E7EB;min-height:calc(100vh - 56px)}
.telefono{width:375px;height:780px;border:12px solid #111827;border-radius:40px;background:var(--marca-fondo);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.25)}
.tel-cab{display:flex;justify-content:space-between;align-items:center;padding:var(--esp-4);background:var(--marca-cabecera-fondo);color:var(--marca-cabecera-texto);border-bottom:1px solid var(--marca-borde);font-weight:var(--peso-semi)}.tel-cab .logo::before{font-size:var(--fs-lg)}
.tel-cuerpo{flex:1;overflow:auto;padding:var(--esp-4)}.tel-cuerpo h2{margin-top:0}.tel-acciones{margin-top:var(--esp-4)}
.tel-nav{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--marca-borde);background:var(--marca-superficie)}.tel-nav a{min-height:56px;display:grid;place-items:center;font-size:var(--fs-sm);color:var(--marca-texto-suave);text-decoration:none}.tel-nav a.on{color:var(--marca-primario);font-weight:700;box-shadow:inset 0 3px 0 var(--marca-primario)}
.desarrollado{opacity:.85}
`;

const JS = `
const LOGO='${LOGO_COLOR}';
const MARCAS=${JSON.stringify(Object.fromEntries(Object.entries(MARCAS).map(([k, [n]]) => [k, n])))};
function ir(id){document.querySelectorAll('.pantalla').forEach(p=>p.classList.toggle('on',p.id==='p-'+id));document.querySelectorAll('.marco [data-ir]').forEach(b=>b.classList.toggle('on',b.dataset.ir===id));history.replaceState(null,'','#'+id);scrollTo(0,0)}
function marca(k){document.body.dataset.marca=k;document.getElementById('sel-marca').value=k;document.querySelectorAll('[data-nombre]').forEach(e=>{if(e.classList.contains('logo')){e.dataset.texto=k==='vectixia'?'':MARCAS[k];e.innerHTML=k==='vectixia'?'<img src="'+LOGO+'" alt="VectixIA">':''}else e.textContent=MARCAS[k]});
  const cs=getComputedStyle(document.body);document.querySelectorAll('[data-hex]').forEach(i=>i.value=cs.getPropertyValue(i.dataset.hex).trim());
  document.getElementById('aviso-contraste').style.display=k==='vectixia'||k==='bordo'?'inline-flex':'none'}
addEventListener('DOMContentLoaded',()=>{const q=new URLSearchParams(location.search);marca(q.get('marca')||'vectixia');ir(location.hash.slice(1)||'inicio')});
`;

const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>VectixIA Inmora · Bocetos de pantallas (Fase 0)</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700&family=Montserrat:wght@600;700&family=Lato:wght@400;700&family=Roboto:wght@400;500;600;700&family=Open+Sans:wght@400;600;700&display=swap">
<style>:root{--fuente-inter:'Inter';--fuente-sora:'Sora';--fuente-montserrat:'Montserrat';--fuente-lato:'Lato';--fuente-roboto:'Roboto';--fuente-open-sans:'Open Sans'}
${tokensCss}
${CSS}</style><script>${JS}</script></head><body>
<div class="marco"><div class="marco-fila"><img class="marco-logo" src="${LOGO_BLANCO}" alt="VectixIA"><b>Inmora · Bocetos (Fase 0)</b>
<label class="marco-marca">Marca <select id="sel-marca" onchange="marca(this.value)">${Object.entries(MARCAS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div>
<nav class="marco-fila">${P.map(([id, t]) => `<button data-ir="${id}" onclick="ir('${id}')">${t}</button>`).join('')}</nav></div>
${P.map(([id, , c]) => `<div class="pantalla" id="p-${id}">${c}</div>`).join('\n')}
</body></html>`;

writeFileSync(new URL('./pantallas.html', import.meta.url), html);
console.log(`pantallas.html generado: ${P.length} pantallas, ${Object.keys(MARCAS).length} marcas`);
