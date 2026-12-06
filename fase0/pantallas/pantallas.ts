// VectixIA Inmora · Bocetos navegables de la Fase 0.
// Genera fase0/pantallas/pantallas.html: 8 pantallas clave, con selector de marca (los tokens de fase0/marca).
// node fase0/pantallas/pantallas.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { MARCA_VECTIXIA, generarTokens, cssDeTokens, type MarcaEntrada } from '../../src/dominio/tokens-marca.ts';

const MARCAS: Record<string, [string, MarcaEntrada]> = {
  vectixia: ['VectixIA Inmora', MARCA_VECTIXIA],
  parque: ['Inmobiliaria del Parque', { colorPrimario: '#1F5130', colorSecundario: '#E0A526', colorFondo: '#FAFAF7', colorTexto: '#2B2B2B', fuenteTitulos: 'montserrat', fuenteTexto: 'lato', radioBordes: 'redondeado', estiloCabecera: 'oscura' }],
  bordo: ['Bordó Propiedades', { colorPrimario: '#7A1F2B', colorSecundario: '#C9B79C', colorFondo: '#FFFFFF', colorTexto: '#1F2937', fuenteTitulos: 'roboto', fuenteTexto: 'open-sans', radioBordes: 'recto', estiloCabecera: 'color' }],
};

// Logos del Manual de Marca de VectixIA (copiados de CRM v3 y del sitio), embebidos para que el HTML abra solo.
const logo = (f: string) => 'data:image/png;base64,' + readFileSync(new URL(`./marca/${f}`, import.meta.url)).toString('base64');
const LOGO_COLOR = logo('logo-horizontal-transparente.png');
const LOGO_BLANCO = logo('logo-vectixia-blanco.png');
const LOGO_ISO = logo('logo-isotipo-transparente.png');

// Logos inventados para las dos marcas de ejemplo (ficticias). SVG con currentColor:
// toman el color de texto de donde se apoyan (negativo en cabecera oscura, a color en fondo claro).
// El acento usa el color secundario de la marca.
const LOGOS_EJEMPLO: Record<string, { simbolo: string; texto: string; ancho: number }> = {
  parque: {
    // Techo a dos aguas con la copa de un árbol: un hogar con verde alrededor.
    simbolo: '<path d="M5 25 24 8l19 17" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="30" r="10.5" fill="var(--marca-secundario)"/><rect x="22" y="34" width="4" height="13" rx="2" fill="currentColor"/>',
    texto: '<text x="56" y="21" font-family="Lato, sans-serif" font-size="15" fill="currentColor" letter-spacing=".3">Inmobiliaria</text><text x="55" y="44" font-family="Montserrat, sans-serif" font-weight="700" font-size="23" fill="currentColor">del Parque</text>',
    ancho: 198,
  },
  bordo: {
    // Puerta de arco con su hoja en beige: la entrada a la propiedad.
    simbolo: '<path d="M6 48V21a17 17 0 0 1 34 0v27z" fill="currentColor"/><path d="M14 48V23a9 9 0 0 1 18 0v25z" fill="var(--marca-secundario)"/><circle cx="27" cy="37" r="1.8" fill="currentColor"/>',
    texto: '<text x="52" y="30" font-family="Roboto, sans-serif" font-weight="700" font-size="26" fill="currentColor" letter-spacing="-.3">Bordó</text><text x="53" y="46" font-family="Open Sans, sans-serif" font-size="11.5" fill="currentColor" letter-spacing="1.2">Propiedades</text>',
    ancho: 178,
  },
};

const tokensCss = Object.entries(MARCAS)
  .map(([k, [, m]]) => cssDeTokens(generarTokens(m)).replace(':root', `body[data-marca="${k}"]`))
  .join('\n');

// ---------- Datos de ejemplo (ficticios) ----------
const PROPS = [
  { cod: 'LP-0142', tit: 'Departamento 3 ambientes con balcón', zona: 'La Plata, Centro', precio: 'USD 128.000', op: 'Venta', m2: 72, amb: 3, dor: 2, ban: 1, coch: 1, est: 'Activa', x: 32, y: 40, dest: true },
  { cod: 'CB-0087', tit: 'Casa con jardín y pileta', zona: 'City Bell', precio: 'USD 245.000', op: 'Venta', m2: 180, amb: 5, dor: 3, ban: 2, coch: 2, est: 'Reservada', x: 18, y: 18 },
  { cod: 'LP-0156', tit: 'Monoambiente a estrenar', zona: 'La Plata, Plaza Moreno', precio: '$ 420.000 / mes', op: 'Alquiler', m2: 34, amb: 1, dor: 0, ban: 1, coch: 0, est: 'Activa', x: 46, y: 52 },
  { cod: 'GO-0021', tit: 'PH 4 ambientes reciclado', zona: 'Gonnet', precio: 'USD 159.000', op: 'Venta', m2: 110, amb: 4, dor: 3, ban: 2, coch: 0, est: 'Activa', x: 26, y: 28 },
  { cod: 'LP-0160', tit: 'Oficina con cochera', zona: 'La Plata, Tribunales', precio: '$ 690.000 / mes', op: 'Alquiler', m2: 58, amb: 2, dor: 0, ban: 1, coch: 1, est: 'Pendiente de revisión', x: 52, y: 44 },
  { cod: 'TO-0009', tit: 'Lote 600 m² en barrio cerrado', zona: 'Tolosa', precio: 'USD 62.000', op: 'Venta', m2: 600, amb: 0, dor: 0, ban: 0, coch: 0, est: 'Activa', x: 40, y: 22 },
];

// Íconos de trazo (24×24, currentColor). Reemplazan los símbolos unicode, que cambian según el equipo.
const IC: Record<string, string> = {
  panel: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  casa: 'M3 10.5 12 3l9 7.5M5 9v11h14V9M10 20v-6h4v6',
  embudo: 'M3 4h18l-7 8.5V18l-4 2v-7.5z',
  llave: 'M10.6 13.4 4 20m3-3 2 2m4.5-6.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z',
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  personas: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3',
  paleta: 'M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.9 1.5-1.7 0-1.4 1-2.3 2.3-2.3H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9zM7.5 11h.01M10 7h.01M14.5 7h.01',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  corazon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  campana: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  camara: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  ubic: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  ruta: 'M3 11 21 3l-8 18-2-8z',
  subir: 'M12 15V4M7 9l5-5 5 5M4 15v5h16v-5',
  bajar: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  mas: 'M12 5v14M5 12h14',
  area: 'M4 4h16v16H4zM4 9h3M4 14h3M9 20v-3M14 20v-3',
  cama: 'M3 19v-9M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5M7 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  bano: 'M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2',
  auto: 'M5 15l1.5-5h11L19 15M4 15h16v4H4zM7 19v1.5M17 19v1.5',
  chat: 'M4 20l1.3-3.9A8 8 0 1 1 8 19z',
  comparar: 'M7 4 3 8l4 4M3 8h13M17 12l4 4-4 4M21 16H8',
  menu: 'M4 6h16M4 12h16M4 18h16',
  atras: 'M15 6l-6 6 6 6',
  imagen: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01',
};
const ic = (n: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const feat = (i: string, t: string) => `<span class="feat">${ic(i)}${t}</span>`;

const foto = (i: number, h = 140, encima = '') => `<div class="foto" style="height:${h}px">${ic('imagen')}${encima}${h > 100 ? `<span class="cnt">1/${8 + (i * 5) % 9}</span>` : ''}</div>`;
const ICON: Record<string, string> = { ok: '✓', av: '!', err: '✕', inf: 'i' };
const chipEstado = (e: string) => {
  const t = e === 'Activa' ? 'ok' : e === 'Reservada' ? 'inf' : e.startsWith('Pendiente') ? 'av' : 'err';
  return `<span class="estado ${t}">${ICON[t]} ${e}</span>`;
};
const tarjeta = (p: (typeof PROPS)[number], i: number) => `
  <article class="tarjeta">${foto(i, 150, `<div class="sobre-foto"><span class="chip">${p.op}</span>${p.dest ? '<span class="chip alt">★ Destacada</span>' : ''}</div>`)}<div class="info">
    <div class="precio">${p.precio}</div><div class="tit">${p.tit}</div><div class="ubic">${ic('ubic')}${p.zona}</div>
    <div class="feats">${feat('area', `${p.m2} m²`)}${p.amb ? feat('casa', `${p.amb} amb.`) : ''}${p.dor ? feat('cama', `${p.dor} dorm.`) : ''}${p.ban ? feat('bano', `${p.ban} baño${p.ban > 1 ? 's' : ''}`) : ''}${p.coch ? feat('auto', 'cochera') : ''}</div>
  </div></article>`;

// Mapa de relleno con el trazado de La Plata: cuadrícula, avenidas cada 6 cuadras, diagonales y plazas.
// En el producto es MapLibre + MapTiler (P-13); el estilo base queda neutro y los pines llevan la marca.
const MAPA_SVG = (() => {
  let calles = '', avenidas = '', plazas = '';
  for (let k = 0; k <= 120; k += 5) calles += `M${k} 0V120M0 ${k}H120`;
  for (let k = 0; k <= 120; k += 30) avenidas += `M${k} 0V120M0 ${k}H120`;
  avenidas += 'M0 0L120 120M120 0L0 120M60 0L0 60M60 0l60 60M0 60l60 60M120 60l-60 60';
  for (const x of [30, 60, 90]) for (const y of [30, 60, 90]) plazas += `<rect x="${x - 2.5}" y="${y - 2.5}" width="5" height="5" class="verde"/>`;
  return `<svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="${calles}" class="calle"/><path d="${avenidas}" class="avenida"/>${plazas}<rect x="55" y="55" width="10" height="10" class="verde"/></svg>`;
})();
const corto = (precio: string) => precio.replace(/(\d+)\.000/, '$1k').replace(' / mes', '');
const mapa = (h: number, activo = -1, controles = true) => `
  <div class="mapa"${h ? ` style="height:${h}px"` : ''}>${MAPA_SVG}
    ${PROPS.map((p, i) => `<button type="button" class="pin${i === activo ? ' act' : ''}" style="left:${p.x * 1.4}%;top:${p.y * 1.25}%" aria-label="${p.cod}, ${p.tit}, ${p.precio}">${corto(p.precio)}</button>`).join('')}
    <button type="button" class="cl" style="left:74%;top:70%" aria-label="24 propiedades en esta zona, acercar">24</button><button type="button" class="cl" style="left:86%;top:46%" aria-label="9 propiedades en esta zona, acercar">9</button>
    ${controles ? `<div class="mapa-ctrl"><button aria-label="Acercar">${ic('mas')}</button><button aria-label="Alejar"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button><button>✎ Dibujar zona</button></div>` : ''}
  </div>`;

const cabeceraPortal = `
  <header class="cab"><span class="logo" data-nombre></span>
    <nav><a href="#">Comprar</a><a href="#">Alquilar</a><a href="#">Emprendimientos</a><a href="#">Tasá tu propiedad</a></nav>
    <div class="cab-der"><a href="#" class="con-ic">${ic('corazon')}Favoritos</a><button class="btn s chico">Ingresar</button></div></header>`;

const pie = `<footer class="pie"><div><b data-nombre></b><br>Calle 7 n.º 1234, La Plata · (221) 555-0000<br>Mat. CMCPBA 0000 · Responsable: Corredor de ejemplo</div>
  <div class="suave">Política de privacidad · Términos · <span class="desarrollado">Desarrollado por VectixIA Inmora</span></div></footer>`;

// ---------- Pantallas ----------
const P: [string, string, string][] = [];

P.push(['inicio', 'Portal: inicio', `
  ${cabeceraPortal}
  <section class="hero"><div class="hero-txt"><h1>Casas, departamentos y lotes en La Plata, City Bell y Gonnet</h1>
    <p>128 propiedades publicadas, todas visitadas por nuestro equipo. Te respondemos en el día.</p>
    <form class="buscador" onsubmit="return false">
      <div class="seg"><button class="on" aria-pressed="true">Comprar</button><button>Alquilar</button><button>Temporario</button></div>
      <div class="campos"><label class="ancho">Barrio o localidad<input value="La Plata, City Bell, Gonnet…"></label>
      <label>Tipo<select><option>Departamento</option></select></label><label>Precio hasta<input value="USD 150.000"></label>
      <button class="btn p grande ancho" onclick="ir('resultados')">${ic('buscar')}Buscar propiedades</button></div></form></div>
    <div class="hero-mapa">${mapa(0, 0, false)}<button class="btn s chico mapa-ir" onclick="ir('resultados')">${ic('ubic')}Ver las 128 en el mapa</button></div></section>
  <section class="bloque"><div class="fila-tit"><h2>Destacadas</h2><a href="#">Ver todas las destacadas</a></div>
    <div class="grilla g3">${PROPS.slice(0, 3).map(tarjeta).join('')}</div></section>
  <section class="bloque banda"><div><h2>¿Querés vender o alquilar tu propiedad?</h2><p>Pedí una tasación sin cargo. Te respondemos en 24 horas.</p></div><button class="btn p grande">Pedir tasación</button></section>
  ${pie}`]);

P.push(['resultados', 'Portal: resultados con mapa', `
  ${cabeceraPortal}
  <div class="barra-filtros"><button type="button" class="filtro on" aria-pressed="true">Venta ✕</button><button type="button" class="filtro on" aria-pressed="true">La Plata y alrededores ✕</button><button type="button" class="filtro" aria-pressed="false">Tipo</button><button type="button" class="filtro" aria-pressed="false">Precio</button><button type="button" class="filtro" aria-pressed="false">Ambientes</button><button type="button" class="filtro" aria-pressed="false">Más filtros</button>
    <span class="der"><span class="suave">128 propiedades</span><select><option>Más recientes</option></select><button class="btn s chico">${ic('campana')}Crear alerta</button></span></div>
  <div class="lista-mapa"><div class="grilla g2">${PROPS.map(tarjeta).join('')}</div>${mapa(620, 0)}</div>`]);

P.push(['ficha', 'Portal: ficha de la propiedad', `
  ${cabeceraPortal}
  <div class="ficha"><div class="miga suave">Inicio › Venta › La Plata › Centro › LP-0142</div>
    <div class="galeria">${foto(1, 330)}<div class="mini">${foto(2, 160)}${foto(3, 160)}</div></div>
    <div class="ficha-cols"><div>
      <div class="fila"><span class="chip">Venta</span><span class="estado ok">✓ Apto crédito</span><span class="suave">Código LP-0142</span></div>
      <h1>Departamento 3 ambientes con balcón</h1><div class="ubic">${ic('ubic')}La Plata, Centro (ubicación aproximada)</div>
      <div class="datos"><div><b>72 m²</b><span>totales</span></div><div><b>65 m²</b><span>cubiertos</span></div><div><b>3</b><span>ambientes</span></div><div><b>2</b><span>dormitorios</span></div><div><b>1</b><span>baño</span></div><div><b>1</b><span>cochera</span></div></div>
      <h2>Descripción</h2><p>Luminoso, al frente, con balcón corrido y vista abierta. Cocina integrada, placares en ambos dormitorios y cochera cubierta. A dos cuadras de Plaza San Martín.</p>
      <h2>Ubicación</h2>${mapa(220, 0)}<p class="suave">Mostramos un área aproximada para cuidar la privacidad del propietario.</p>
      <h2>Cerca de la propiedad</h2><div class="fila"><span class="chip suave-chip">3 escuelas a menos de 500 m</span><span class="chip suave-chip">5 líneas de colectivo</span><span class="chip suave-chip">Plaza a 200 m</span></div>
    </div>
    <aside class="caja-contacto"><div class="precio">USD 128.000</div><div class="suave">Expensas $ 95.000</div>
      <button class="btn wa grande">${ic('chat')}WhatsApp</button><button class="btn p grande">Consultar</button><button class="btn s grande">${ic('agenda')}Agendar visita</button>
      <div class="fila"><button class="btn s chico">${ic('corazon')}Guardar</button><button class="btn s chico">${ic('comparar')}Comparar</button><button class="btn s chico">${ic('bajar')}Ficha PDF</button></div>
      <hr><div class="suave">Te atiende <b>María G.</b>, agente de la propiedad. Suele responder en menos de 1 hora.</div></aside></div></div>
  ${pie}`]);

const lateral = (activo: string) => `
  <aside class="lateral"><span class="logo" data-nombre></span>
    <nav>${[['panel', 'panel', 'Panel'], ['inventario', 'casa', 'Propiedades'], ['demanda', 'embudo', 'Embudo de demanda'], ['captacion', 'llave', 'Embudo de captación'], ['agenda', 'agenda', 'Agenda'], ['personas', 'personas', 'Personas'], ['marca', 'paleta', 'Identidad de marca']]
      .map(([k, i, t]) => `<a href="#" class="${k === activo ? 'on' : ''}" onclick="ir('${k}')">${ic(i)}${t}</a>`).join('')}</nav>
    <div class="usr"><span class="avatar">MG</span><div><b>María G.</b><br><span class="suave">Agente</span></div><a href="#" class="salir">Salir</a></div></aside>`;

P.push(['panel', 'Backoffice: panel', `
  <div class="app">${lateral('panel')}<main>
    <div class="fila-tit"><div><h1>Buen día, María</h1><p class="suave sin-margen">Sábado 6 de diciembre. Esto es lo que necesita tu atención hoy.</p></div><button class="btn p">${ic('mas')}Oportunidad</button></div>
    <div class="panel-cols">
      <section class="panel"><h2>Para resolver ahora</h2><ul class="tareas">
        <li><span class="estado err">✕ SLA vencido</span><div><b>Sofía L.</b> consultó por LP-0142 hace 20 min y nadie respondió.</div><button class="btn p chico">Responder</button></li>
        <li><span class="estado av">! 15 min</span><div><b>Diego R.</b> busca alquiler de 2 ambientes hasta $ 450.000.</div><button class="btn s chico">Responder</button></li>
        <li><span class="estado err">✕ Llave</span><div>La llave de <b>CB-0087</b> lleva 3 días fuera de la oficina.</div><button class="btn s chico">Ver llave</button></li>
        <li><span class="estado av">! 12 días</span><div>Vence la autorización de <b>LP-0142</b>. Conviene renovarla con el propietario.</div><button class="btn s chico">Renovar</button></li>
      </ul></section>
      <section class="panel"><h2>Tu agenda de hoy</h2><ul class="hoy">
        <li><b>10:00</b><div>Visita LP-0142 con Ana P.<br><span class="suave con-ic">${ic('llave')}Llave retirada</span></div></li>
        <li><b>12:30</b><div>Tasación en La Plata con Marta F.</div></li>
        <li><b>16:00</b><div>Visita GO-0021 con Carlos V.</div></li></ul>
        <a href="#" onclick="ir('agenda');return false">Abrir la agenda completa</a></section>
    </div>
    <section class="panel"><h2>Embudo de demanda, últimos 30 días</h2>
      <div class="embudo">${[['Nuevas', 64, 100], ['Contactadas', 52, 81], ['Calificadas', 31, 48], ['Con visita', 18, 28], ['Con oferta', 6, 9], ['Cerradas', 3, 5]].map(([t, n, w]) => `<div class="etapa"><span>${t}</span><div class="barra"><i style="width:${w}%"></i></div><b>${n}</b></div>`).join('')}</div>
      <p class="suave">Primera respuesta en promedio: 38 min. Objetivo de la inmobiliaria: menos de 1 hora.</p></section>
  </main></div>`]);

P.push(['inventario', 'Backoffice: propiedades', `
  <div class="app">${lateral('inventario')}<main>
    <div class="fila-tit"><h1>Propiedades</h1><div class="fila"><button class="btn s">${ic('subir')}Importar Excel o CSV</button><button class="btn p">${ic('mas')}Nueva propiedad</button></div></div>
    <div class="barra-filtros"><input aria-label="Buscar propiedades" placeholder="Buscar por código, dirección o propietario"><button type="button" class="filtro" aria-pressed="false">Estado</button><button type="button" class="filtro" aria-pressed="false">Operación</button><button type="button" class="filtro" aria-pressed="false">Agente</button><button type="button" class="filtro on" aria-pressed="true">Autorización por vencer ✕</button></div>
    <table class="tabla"><thead><tr><th>Propiedad</th><th>Operación</th><th>Precio</th><th>Estado</th><th>Llave</th><th>Autorización</th><th>Consultas (30 días)</th></tr></thead><tbody>
    ${PROPS.map((p, i) => `<tr><td><div class="prop-celda">${foto(i, 40)}<div><b>${p.cod}</b><br><span class="suave">${p.tit}</span></div></div></td><td>${p.op}</td><td>${p.precio}</td><td>${chipEstado(p.est)}</td>
      <td>${i === 1 ? '<span class="estado err">✕ Retirada hace 3 días</span>' : i === 3 ? '<span class="suave">Juan P. (vuelve 18 h)</span>' : '<span class="suave">En oficina</span>'}</td>
      <td>${i === 0 ? '<span class="estado av">! Vence en 12 días</span>' : '<span class="suave">15/04/2027</span>'}</td><td>${[14, 6, 22, 9, 0, 3][i]}</td></tr>`).join('')}
    </tbody></table></main></div>`]);

const tarjetaOp = (n: string, d: string, extra = '', sel = false) => `<div class="op${sel ? ' sel' : ''}"><button type="button" class="op-mover" aria-label="Mover ${n} a otra etapa" title="Mover a otra etapa">${ic('comparar')}</button><b>${n}</b><div class="suave">${d}</div>${extra}</div>`;
const kanban = (cols: [string, string[]][]) => `<div class="kanban">${cols.map(([t, ops]) => `<section class="col"><h3>${t}<span>${ops.length}</span></h3>${ops.join('')}</section>`).join('')}</div>`;

P.push(['demanda', 'Backoffice: embudo de demanda', `
  <div class="app">${lateral('demanda')}<main>
    <div class="fila-tit"><h1>Embudo de demanda</h1><div class="fila"><button type="button" class="filtro" aria-pressed="false">Mis oportunidades</button><button type="button" class="filtro" aria-pressed="false">Venta y alquiler</button><button class="btn p">${ic('mas')}Oportunidad</button></div></div>
    ${kanban([
      ['Nuevo', [tarjetaOp('Diego R.', 'Alquiler · 2 amb. · hasta $ 450.000', '<span class="estado av">! SLA: responder en 15 min</span>', true), tarjetaOp('Sofía L.', 'Compra · consulta por LP-0142', '<span class="estado err">✕ SLA vencido hace 20 min</span>')]],
      ['Contactado', [tarjetaOp('Laura M.', 'Compra · 3 amb. · USD 130k', '<span class="suave">WhatsApp · hace 2 h</span>')]],
      ['Calificado', [tarjetaOp('Pablo T.', 'Compra · casa · City Bell', '<span class="estado inf">i 4 propiedades enviadas · 2 le interesan</span>')]],
      ['Visita programada', [tarjetaOp('Ana P.', 'LP-0142 · mañana 10:00', '<span class="estado ok">✓ Confirmada</span>')]],
      ['Visita realizada', [tarjetaOp('Carlos V.', 'GO-0021 · ayer', '<span class="suave">Devolución: le gustó, consulta financiación</span>')]],
      ['Oferta / reserva', [tarjetaOp('Familia Q.', 'CB-0087 · ofertó USD 235k', '<span class="estado inf">i Esperando al propietario</span>')]],
    ])}</main></div>`]);

P.push(['captacion', 'Backoffice: embudo de captación', `
  <div class="app">${lateral('captacion')}<main>
    <div class="fila-tit"><h1>Embudo de captación</h1><div class="fila"><button type="button" class="filtro" aria-pressed="false">Todas las sucursales</button><button class="btn p">${ic('mas')}Propietario</button></div></div>
    ${kanban([
      ['Contacto', [tarjetaOp('Roberto S.', 'Casa · Villa Elisa · quiere vender', '<span class="suave">Formulario "Tasá tu propiedad"</span>')]],
      ['Tasación agendada', [tarjetaOp('Marta F.', 'Depto · La Plata · jueves 16:00', '<span class="estado ok">✓ Confirmada</span>')]],
      ['Tasada', [tarjetaOp('Hugo D.', 'PH · Gonnet', '<span class="estado inf">i ACM: USD 150–162k · sugerido 158k</span>', true)]],
      ['Autorización firmada', [tarjetaOp('Elena B.', 'Lote · Tolosa · exclusiva 180 días', '<span class="estado av">! Faltan fotos para publicar</span>')]],
      ['Publicada', [tarjetaOp('Jorge N.', 'LP-0156 · publicada hace 5 días', '<span class="suave">320 vistas · 6 consultas</span>')]],
    ])}</main></div>`]);

const EVENTOS: [number, number, number, string, string, string][] = [
  // día (0 = lunes), hora inicio, duración (h), tipo, título, detalle
  [0, 10, 1, 'visita', 'Visita LP-0156', 'Martín S.'], [0, 15, 1.5, 'tasacion', 'Tasación', 'Casa en Villa Elisa'],
  [1, 9, 1, 'firma', 'Firma de reserva', 'CB-0087 · Familia Q.'], [1, 17, 1, 'visita', 'Visita GO-0021', 'Laura M.'],
  [2, 11, 1, 'visita', 'Visita LP-0142', 'Pablo T.'], [2, 14, 2, 'tasacion', 'Tasación', 'PH en Gonnet'],
  [3, 16, 1, 'tasacion', 'Tasación', 'Depto en La Plata'], [4, 10, 1, 'visita', 'Visita TO-0009', 'Lucía B.'],
  [5, 10, 1, 'visita', 'Visita LP-0142', 'Ana P.'], [5, 12.5, 1, 'tasacion', 'Tasación', 'Marta F.'], [5, 16, 1, 'visita', 'Visita GO-0021', 'Carlos V.'],
];
const TIPOS: Record<string, string> = { visita: 'Visita', tasacion: 'Tasación', firma: 'Firma' };
P.push(['agenda', 'Backoffice: agenda', `
  <div class="app">${lateral('agenda')}<main>
    <div class="fila-tit"><div><h1>Agenda</h1><p class="suave sin-margen">Semana del 1 al 6 de diciembre</p></div>
      <div class="fila"><div class="seg"><button>Día</button><button class="on" aria-pressed="true">Semana</button><button>Mes</button></div><button type="button" class="filtro" aria-pressed="false">Solo mis eventos</button><button class="btn p">${ic('mas')}Evento</button></div></div>
    <div class="leyenda">${Object.entries(TIPOS).map(([k, t]) => `<span class="ev-tipo ${k}"><i></i>${t}</span>`).join('')}</div>
    <div class="semana">
      <div class="horas">${Array.from({ length: 10 }, (_, i) => `<span>${9 + i}:00</span>`).join('')}</div>
      ${['Lun 1', 'Mar 2', 'Mié 3', 'Jue 4', 'Vie 5', 'Sáb 6'].map((d, di) => `<div class="dia${di === 5 ? ' hoy' : ''}"><h3>${d}</h3><div class="dia-cuerpo">
        ${EVENTOS.filter((e) => e[0] === di).map(([, h, dur, t, tit, det]) => `<button type="button" class="ev ${t}" style="top:${(h - 9) * 56}px;height:${dur * 56 - 4}px"><b>${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'} ${tit}</b><span>${det}</span></button>`).join('')}
      </div></div>`).join('')}
    </div>
  </main></div>`]);

const PERSONAS: [string, string[], string, string, boolean][] = [
  ['Ana P.', ['Interesada'], 'Compra · 3 amb. · La Plata', 'Visita mañana 10:00', true],
  ['Hugo D.', ['Propietario'], 'PH en Gonnet · tasado', 'Esperando autorización', true],
  ['Familia Q.', ['Interesada'], 'Compra · casa · City Bell', 'Ofertó USD 235k', true],
  ['Elena B.', ['Propietaria'], 'Lote en Tolosa · exclusiva', 'Faltan fotos', true],
  ['Diego R.', ['Interesado'], 'Alquiler · 2 amb.', 'Sin responder (15 min)', false],
  ['Jorge N.', ['Propietario', 'Interesado'], 'Vende LP-0156 · busca casa', 'Llamada hace 2 días', true],
  ['Inmobiliaria Sur', ['Colega'], 'Comparte 3 búsquedas', 'Comisión compartida 50 %', true],
];
P.push(['personas', 'Backoffice: personas', `
  <div class="app">${lateral('personas')}<main>
    <div class="fila-tit"><h1>Personas</h1><div class="fila"><button class="btn s">${ic('subir')}Importar contactos</button><button class="btn p">${ic('mas')}Persona</button></div></div>
    <div class="barra-filtros"><input aria-label="Buscar personas" placeholder="Buscar por nombre, teléfono o correo"><button type="button" class="filtro" aria-pressed="false">Interesados</button><button type="button" class="filtro" aria-pressed="false">Propietarios</button><button type="button" class="filtro" aria-pressed="false">Colegas</button><button type="button" class="filtro" aria-pressed="false">Sin consentimiento</button></div>
    <div class="personas-cols">
      <table class="tabla"><thead><tr><th>Persona</th><th>Rol</th><th>Qué busca o qué ofrece</th><th>Última novedad</th><th>Consentimiento</th></tr></thead><tbody>
        ${PERSONAS.map(([n, roles, q, u, c], i) => `<tr${i === 1 ? ' class="sel"' : ''}><td><div class="prop-celda"><span class="avatar">${n.split(' ').map((x) => x[0]).join('').slice(0, 2)}</span><b>${n}</b></div></td><td>${roles.map((r) => `<span class="chip suave-chip">${r}</span>`).join(' ')}</td><td>${q}</td><td class="suave">${u}</td><td>${c ? '<span class="estado ok">✓ Dado</span>' : '<span class="estado av">! Pedir</span>'}</td></tr>`).join('')}
      </tbody></table>
      <aside class="panel ficha-persona"><div class="fila"><span class="avatar grande">HD</span><div><h2 class="sin-margen">Hugo D.</h2><span class="chip suave-chip">Propietario</span></div></div>
        <div class="fila acciones"><button class="btn wa chico">${ic('chat')}WhatsApp</button><button class="btn s chico">${ic('agenda')}Agendar</button></div>
        <h3>Su propiedad</h3><p>PH 4 ambientes en Gonnet. ACM: USD 150–162k, sugerido 158k.</p>
        <h3>Historial</h3><ol class="historial">
          <li><b>Hoy</b> Se le envió la tasación por correo.</li><li><b>Jueves</b> Tasación en la propiedad con María G.</li><li><b>Lunes</b> Completó el formulario "Tasá tu propiedad".</li></ol>
        <p class="suave">Aceptó el tratamiento de sus datos (Ley 25.326) el lunes desde el formulario del portal.</p></aside>
    </div>
  </main></div>`]);

P.push(['marca', 'Backoffice: identidad de marca', `
  <div class="app">${lateral('marca')}<main>
    <div class="fila-tit"><h1>Identidad de marca</h1><div class="fila"><span class="estado inf">i Borrador sin publicar</span><button class="btn s">Ver historial</button><button class="btn p">Publicar</button></div></div>
    <section class="panel manuales" aria-labelledby="tit-manuales"><div class="fila-tit"><h2 id="tit-manuales">Manuales de marca</h2><button class="btn s chico">+ Nuevo manual</button></div>
      <p class="suave">Se aplica uno solo a todo el sistema: portal, backoffice, correos y PDF. Los demás quedan guardados para usarlos cuando quieras.</p>
      <ul class="manuales-lista">${Object.entries(MARCAS).map(([k, [n, m]], i) => `<li data-manual="${k}"><span class="manual-iso" data-variante="isotipo" data-de="${k}" style="--marca-primario:${m.colorPrimario};--marca-secundario:${m.colorSecundario}"></span><span><b>${n}${k === 'vectixia' ? ' (por defecto)' : ''}</b><span class="suave">Versión ${3 - i} publicada${i === 2 ? ' · 1 borrador' : ''}</span></span><span class="estado ok manual-aplicado">✓ Aplicado</span><button class="btn s chico manual-aplicar" onclick="marca('${k}')">Aplicar</button><button class="btn s chico">Editar</button></li>`).join('')}</ul></section>
    <h2 class="editando">Editando: <span data-nombre></span></h2>
    <div class="marca-cols"><div class="panel">
      <h2>Logos</h2><div class="logos"><div class="logo-caja"><div class="logo-vista" data-variante="principal"></div>Logo principal</div><div class="logo-caja oscuro"><div class="logo-vista" data-variante="negativo"></div>Logo negativo</div><div class="logo-caja"><div class="logo-vista" data-variante="isotipo"></div>Isotipo</div></div>
      <h2>Colores</h2><div class="colores">
        <label><span class="muestra" style="background:var(--marca-primario)"></span>Primario<input class="hex" data-hex="--marca-primario"></label>
        <label><span class="muestra" style="background:var(--marca-secundario)"></span>Secundario<input class="hex" data-hex="--marca-secundario"></label>
        <label><span class="muestra" style="background:var(--marca-fondo)"></span>Fondo<input class="hex" data-hex="--marca-fondo"></label>
        <label><span class="muestra" style="background:var(--marca-texto)"></span>Texto<input class="hex" data-hex="--marca-texto"></label></div>
      <p class="estado av" id="aviso-contraste">! Secundario: contraste bajo sobre blanco. Se usa en franjas; para textos el sistema usa una versión más oscura.</p>
      <h2>Tipografía y estilo</h2><div class="campos2"><label>Títulos<select data-campo="fuenteTitulos"><option value="sora">Sora</option><option value="montserrat">Montserrat</option><option value="roboto">Roboto</option></select></label><label>Texto<select data-campo="fuenteTexto"><option value="inter">Inter</option><option value="lato">Lato</option><option value="open-sans">Open Sans</option></select></label>
        <label>Bordes<select data-campo="radioBordes"><option value="suave">Suaves</option><option value="recto">Rectos</option><option value="redondeado">Redondeados</option></select></label><label>Cabecera<select data-campo="estiloCabecera"><option value="clara">Clara</option><option value="oscura">Oscura</option><option value="color">De color</option></select></label></div>
      <h2>Fotos y documentos</h2><label class="check"><input type="checkbox" checked> Marca de agua en las fotos (abajo a la derecha, 40 %)</label><label class="check"><input type="checkbox" checked> Mostrar "Desarrollado por VectixIA Inmora" en el pie</label>
    </div>
    <div class="panel"><h2>Vista previa</h2><div class="seg"><button class="on" aria-pressed="true">Portal</button><button>Backoffice</button><button>PDF</button></div>
      <div class="preview">${cabeceraPortal}<div class="bloque"><div class="grilla g2">${PROPS.slice(0, 2).map(tarjeta).join('')}</div></div></div></div></div>
  </main></div>`]);

P.push(['pwa', 'App del agente (celular)', `
  <div class="pwa-escena">
    <div class="telefono"><div class="tel-cab"><span class="logo" data-nombre></span><button class="tel-btn" aria-label="Menú">${ic('menu')}</button></div>
      <div class="tel-cuerpo"><h2>Hoy, sábado 6</h2>
        <div class="op sel"><b>10:00 · Visita LP-0142</b><div class="suave">Ana P. · Calle 7 n.º 1234, 4.º B</div><div class="fila"><span class="estado ok">✓ Confirmada</span><span class="suave con-ic">${ic('llave')}Llave retirada</span></div></div>
        <div class="op"><b>12:30 · Tasación</b><div class="suave">Marta F. · Depto en La Plata</div></div>
        <div class="op"><b>16:00 · Visita GO-0021</b><div class="suave">Carlos V.</div></div>
        <div class="tel-acciones"><button class="btn p grande">${ic('camara')}Sacar fotos</button><button class="btn s grande">${ic('ruta')}Cómo llegar</button></div></div>
      <nav class="tel-nav"><a href="#" class="on">${ic('agenda')}Agenda</a><a href="#">${ic('casa')}Propiedades</a><a href="#">${ic('personas')}Clientes</a><a href="#">${ic('menu')}Más</a></nav></div>
    <div class="telefono"><div class="tel-cab"><span class="con-ic">${ic('atras')}Devolución de la visita</span></div>
      <div class="tel-cuerpo"><h2>LP-0142 · Ana P.</h2><label>¿Cómo le fue?</label>
        <div class="seg vert"><button>Le encantó</button><button class="on" aria-pressed="true">Le gustó, tiene dudas</button><button>No es lo que busca</button></div>
        <label>Comentario para el equipo</label><textarea>Le preocupa el ruido de la avenida. Quiere ver otra opción al contrafrente.</textarea>
        <label>Texto para el propietario (opcional)</label><textarea>La visita fue positiva; la interesada evalúa la propuesta.</textarea>
        <label class="check"><input type="checkbox" checked> Devolver la llave a la oficina</label>
        <button class="btn p grande">Guardar devolución</button></div></div>
  </div>`]);

// ---------- Estilos (solo tokens) ----------
const CSS = `
*{box-sizing:border-box}body{margin:0;background:#D1D5DB;font-family:Arial,sans-serif}
.marco{display:flex;flex-direction:column;gap:10px;padding:10px 20px;background:#111827;color:#F9FAFB;position:sticky;top:0;z-index:99;font:14px Arial}
.marco-fila{display:flex;gap:8px 16px;align-items:center;flex-wrap:wrap}.marco-logo{height:30px;display:block}.marco b{font-size:15px;font-weight:600}.marco-nota{font-size:12px;color:#CBD5E1}.marco-marca{margin:0 0 0 auto!important;color:#F9FAFB;font-weight:400!important;display:flex!important;gap:8px;align-items:center}.marco select,.marco button{font:13px Arial;padding:6px 8px;border-radius:6px;border:0;cursor:pointer}.marco button{padding:4px 7px;font-size:12px}.marco button.on{background:#16B8D4;color:#0B1220;font-weight:700}
.pantalla{display:none;background:var(--marca-fondo);color:var(--marca-texto);font:var(--peso-normal) var(--fs-base)/var(--lh-texto) var(--marca-fuente-texto);min-height:calc(100vh - 56px)}
.pantalla.on{display:block}
h1,h2,h3{font-family:var(--marca-fuente-titulos);color:var(--marca-titulo);margin:0;line-height:var(--lh-titulo)}h1{font-size:var(--fs-3xl)}h2{font-size:var(--fs-xl);margin:var(--esp-6) 0 var(--esp-3)}
a{color:var(--marca-enlace);cursor:pointer}.suave{color:var(--marca-texto-suave);font-size:var(--fs-md)}
.fila{display:flex;gap:var(--esp-2);align-items:center;flex-wrap:wrap}.fila-tit{display:flex;justify-content:space-between;align-items:center;gap:var(--esp-4);margin-bottom:var(--esp-4);flex-wrap:wrap}.fila-tit h2{margin:0}
.btn{min-height:var(--tactil-min);padding:0 var(--esp-4);border-radius:var(--radio-md);font:var(--peso-semi) var(--fs-base) var(--marca-fuente-texto);border:1px solid transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.btn.p{background:var(--marca-primario);color:var(--marca-sobre-primario)}.btn.p:hover{background:var(--marca-primario-hover)}
.btn.s{background:var(--marca-superficie);color:var(--marca-primario);border-color:var(--marca-borde-campo)}.btn.chico{min-height:36px;font-size:var(--fs-md)}.btn.grande{width:100%;min-height:48px;margin-top:var(--esp-2)}
.btn.wa{background:var(--estado-exito);color:#fff}
.btn:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,a:focus-visible,button:focus-visible{outline:3px solid var(--marca-foco);outline-offset:2px}
input,select,textarea{min-height:var(--tactil-min);padding:0 var(--esp-3);border:1px solid var(--marca-borde-campo);border-radius:var(--radio-sm);font:inherit;color:var(--marca-texto);background:var(--marca-superficie);width:100%}textarea{min-height:80px;padding:var(--esp-2) var(--esp-3)}
label{display:block;font-size:var(--fs-md);font-weight:var(--peso-semi);margin-top:var(--esp-3)}
.chip{display:inline-flex;align-items:center;gap:4px;padding:2px 10px;border-radius:var(--radio-pildora);font-size:var(--fs-sm);font-weight:var(--peso-semi);background:var(--marca-secundario);color:var(--marca-sobre-secundario)}
.chip.alt{background:var(--marca-primario);color:var(--marca-sobre-primario)}.chip.suave-chip{background:var(--marca-primario-suave);color:var(--marca-primario)}
.estado{white-space:nowrap;display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-sm);font-weight:var(--peso-semi);padding:1px 8px;border-radius:var(--radio-sm);margin-top:4px}
.estado.ok{background:var(--estado-exito-suave);color:var(--estado-exito)}.estado.err{background:var(--estado-error-suave);color:var(--estado-error)}.estado.av{background:var(--estado-aviso-suave);color:var(--estado-aviso)}.estado.inf{background:var(--estado-info-suave);color:var(--estado-info)}
.foto{background:var(--marca-columna);border-radius:var(--radio-md);position:relative;display:grid;place-items:center;color:var(--marca-texto-suave)}.foto>.ic{width:28px;height:28px;opacity:.55}
.cnt{position:absolute;right:8px;bottom:8px;padding:1px 8px;border-radius:var(--radio-pildora);background:rgba(0,0,0,.55);color:#fff;font-size:var(--fs-sm)}.sobre-foto{position:absolute;left:10px;top:10px;display:flex;gap:6px}
.cab{display:flex;align-items:center;gap:var(--esp-6);padding:0 var(--esp-8);min-height:68px;background:var(--marca-cabecera-fondo);color:var(--marca-cabecera-texto);border-bottom:1px solid var(--marca-borde)}
.cab nav{display:flex;gap:var(--esp-5);font-weight:var(--peso-semi)}.cab a{color:inherit;text-decoration:none}.cab a:hover{text-decoration:underline}.cab-der{margin-left:auto;display:flex;gap:var(--esp-4);align-items:center}
.logo{display:inline-flex;align-items:center}.logo img,.logo svg{height:40px;width:auto;display:block}.logo svg{height:46px}.lateral .logo img{height:30px}.lateral .logo svg{height:40px}.tel-cab .logo img,.preview .logo img{height:28px}.tel-cab .logo svg,.preview .logo svg{height:34px}
.logo-vista{height:64px;display:grid;place-items:center;margin-bottom:var(--esp-2);color:var(--marca-primario)}.logo-vista img,.logo-vista svg{max-height:52px;max-width:100%;width:auto}.logo-caja.oscuro .logo-vista{color:#fff}.logo::before{content:attr(data-texto);font:var(--peso-negrita) var(--fs-2xl) var(--marca-fuente-titulos)}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);min-height:560px;border-bottom:1px solid var(--marca-borde)}
.hero-txt{padding:var(--esp-12) var(--esp-8);display:flex;flex-direction:column;justify-content:center;gap:var(--esp-4)}
.hero h1{font-size:clamp(32px,3.4vw,50px);letter-spacing:-.025em;line-height:1.08;max-width:15ch}.hero p{font-size:var(--fs-lg);max-width:46ch;margin:0;color:var(--marca-texto-suave)}
.hero-mapa{position:relative}.hero-mapa .mapa{position:absolute;inset:0;border:0;border-left:1px solid var(--marca-borde);border-radius:0}.mapa-ir{position:absolute;left:var(--esp-5);bottom:var(--esp-5);box-shadow:var(--marca-sombra-2)}
.buscador{background:var(--marca-superficie);color:var(--marca-texto);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);padding:var(--esp-4);box-shadow:var(--marca-sombra-2);max-width:520px;margin-top:var(--esp-2)}
.campos{display:grid;grid-template-columns:1fr 1fr;gap:0 var(--esp-3);align-items:end}.campos .ancho{grid-column:1/-1}.campos .btn{margin-top:var(--esp-4)}
.seg{display:inline-flex;gap:4px;background:var(--marca-primario-suave);padding:4px;border-radius:var(--radio-md)}.seg button{border:0;background:none;padding:8px 14px;border-radius:var(--radio-sm);font:var(--peso-semi) var(--fs-md) var(--marca-fuente-texto);color:var(--marca-primario);cursor:pointer;min-height:36px}.seg button.on{background:var(--marca-superficie);box-shadow:var(--marca-sombra-1)}
.seg.vert{display:flex;flex-direction:column;width:100%}.seg.vert button{text-align:left}
.bloque{padding:var(--esp-8)}.grilla{display:grid;gap:var(--esp-5)}.g3{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:repeat(2,1fr)}
.tarjeta{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);overflow:hidden}.tarjeta .foto{border-radius:0}
.info{padding:var(--esp-4);display:flex;flex-direction:column;gap:4px}
.ic{width:18px;height:18px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.btn .ic{width:18px;height:18px}.con-ic,.ubic{display:inline-flex;align-items:center;gap:6px}.ubic{color:var(--marca-texto-suave);font-size:var(--fs-md)}.ubic .ic{width:16px;height:16px}
.feats{display:flex;flex-wrap:wrap;gap:4px var(--esp-4);margin-top:var(--esp-2);padding-top:var(--esp-3);border-top:1px solid var(--marca-borde-suave);font-size:var(--fs-md)}.feat{display:inline-flex;align-items:center;gap:5px}.feat .ic{width:16px;height:16px;color:var(--marca-secundario-texto)}.precio{font:var(--peso-negrita) var(--fs-2xl) var(--marca-fuente-titulos);color:var(--marca-titulo)}.tit{font-weight:var(--peso-semi)}
.banda{display:flex;justify-content:space-between;align-items:center;gap:var(--esp-6);background:var(--marca-secundario-suave);margin:0 var(--esp-8) var(--esp-8);border-radius:var(--radio-lg)}.banda h2{margin-top:0}.banda .btn{width:auto;padding:0 var(--esp-8)}
.pie{display:flex;justify-content:space-between;gap:var(--esp-6);padding:var(--esp-6) var(--esp-8);border-top:1px solid var(--marca-borde);background:var(--marca-superficie);font-size:var(--fs-md)}
.barra-filtros{display:flex;gap:var(--esp-2);align-items:center;flex-wrap:wrap;padding:var(--esp-3) var(--esp-8);background:var(--marca-superficie);border-bottom:1px solid var(--marca-borde)}
main .barra-filtros{padding:var(--esp-3);border:1px solid var(--marca-borde);border-radius:var(--radio-md);margin-bottom:var(--esp-4)}main .barra-filtros input{max-width:340px}
.filtro{border:1px solid var(--marca-borde-campo);border-radius:var(--radio-pildora);padding:0 14px;min-height:36px;font:inherit;font-size:var(--fs-md);color:var(--marca-texto);cursor:pointer;background:var(--marca-superficie);white-space:nowrap}.filtro.on{background:var(--marca-primario);color:var(--marca-sobre-primario);border-color:var(--marca-primario)}
.barra-filtros .der{margin-left:auto;display:flex;gap:var(--esp-2);align-items:center}.barra-filtros select{width:auto;min-height:36px}
.lista-mapa{display:grid;grid-template-columns:1.15fr 1fr;gap:var(--esp-5);padding:var(--esp-5) var(--esp-8)}.lista-mapa .mapa{position:sticky;top:70px}
.mapa{position:relative;background:#E8ECEF;border:1px solid var(--marca-borde);border-radius:var(--radio-md);overflow:hidden}.mapa>svg{position:absolute;inset:0;width:100%;height:100%}.calle{stroke:#fff;stroke-width:.5;fill:none}.avenida{stroke:#fff;stroke-width:1.6;fill:none}.verde{fill:#CFE3CB}
.pin{border:0;position:absolute;transform:translate(-50%,-100%);padding:3px 9px;border-radius:var(--radio-pildora);background:var(--mapa-pin);color:var(--marca-sobre-primario);font:var(--peso-semi) var(--fs-sm) var(--marca-fuente-texto);white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.25);cursor:pointer}.pin::after{content:"";position:absolute;left:50%;bottom:-5px;margin-left:-5px;border:5px solid transparent;border-bottom:0;border-top-color:var(--mapa-pin)}
.pin.act{background:var(--mapa-pin-activo);z-index:2;transform:translate(-50%,-100%) scale(1.12)}.pin.act::after{border-top-color:var(--mapa-pin-activo)}
.cl{border:0;cursor:pointer;font:inherit;position:absolute;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--mapa-cluster);color:var(--mapa-cluster-texto);font-weight:700;box-shadow:0 0 0 5px var(--mapa-cluster-anillo)}
.mapa-ctrl{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;align-items:flex-end;gap:6px}.mapa-ctrl button{display:inline-flex;align-items:center;justify-content:center;min-height:36px;border:1px solid var(--marca-borde-campo);background:var(--marca-superficie);color:var(--marca-primario);border-radius:var(--radio-sm);font-weight:700;cursor:pointer;padding:0 10px}
.ficha{padding:var(--esp-5) var(--esp-8)}.galeria{display:grid;grid-template-columns:2fr 1fr;gap:var(--esp-2);margin:var(--esp-3) 0 var(--esp-5)}.mini{display:grid;gap:var(--esp-2)}
.ficha-cols{display:grid;grid-template-columns:1fr 340px;gap:var(--esp-8)}.ficha h1{margin:var(--esp-2) 0 4px}
.datos{display:grid;grid-template-columns:repeat(6,1fr);gap:var(--esp-2);margin:var(--esp-5) 0}.datos div{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-md);padding:var(--esp-3);text-align:center}.datos b{display:block;font-size:var(--fs-xl);color:var(--marca-titulo)}.datos span{font-size:var(--fs-sm)}
.caja-contacto{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);padding:var(--esp-5);box-shadow:var(--marca-sombra-2);align-self:start;position:sticky;top:76px}.caja-contacto .fila{margin-top:var(--esp-3)}hr{border:0;border-top:1px solid var(--marca-borde);margin:var(--esp-4) 0}
.app{display:grid;grid-template-columns:232px 1fr;min-height:calc(100vh - 56px)}
.lateral{background:var(--marca-superficie);border-right:1px solid var(--marca-borde);padding:var(--esp-5) var(--esp-3);display:flex;flex-direction:column;gap:var(--esp-5)}.lateral .logo{padding-left:var(--esp-2);color:var(--marca-primario)}
.lateral nav{display:flex;flex-direction:column;gap:4px}.lateral nav a{display:flex;align-items:center;gap:10px;min-height:var(--tactil-min);padding:0 var(--esp-3);border-radius:var(--radio-md);color:var(--marca-primario);text-decoration:none;font-weight:500}.lateral nav a:hover{background:var(--marca-primario-suave)}.lateral nav a.on{background:var(--marca-primario-suave);color:var(--marca-primario);font-weight:var(--peso-semi);box-shadow:inset 3px 0 0 var(--marca-primario)}
.usr{margin-top:auto;display:flex;align-items:center;gap:var(--esp-2);padding:var(--esp-3) var(--esp-2) 0;border-top:1px solid var(--marca-borde-suave);font-size:var(--fs-md);line-height:1.3}.usr .salir{margin-left:auto;font-size:var(--fs-sm)}.avatar{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--marca-secundario);color:var(--marca-sobre-secundario);font-weight:700;font-size:var(--fs-sm)}
main{padding:var(--esp-6);min-width:0}
.tabla{width:100%;border-collapse:collapse;background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-md);overflow:hidden;font-size:var(--fs-md)}.tabla th{white-space:nowrap;text-align:left;padding:var(--esp-3);background:var(--marca-primario-suave);color:var(--marca-primario);font-weight:var(--peso-semi)}.tabla td{padding:var(--esp-3);border-top:1px solid var(--marca-borde-suave);vertical-align:middle}
.prop-celda{display:flex;gap:var(--esp-3);align-items:center}.prop-celda .foto{width:56px;flex:none}.prop-celda .foto::after{content:""}
.kanban{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:var(--esp-3);overflow-x:auto;padding-bottom:var(--esp-2)}
.col{background:var(--marca-columna);border-radius:var(--radio-lg);padding:var(--esp-3);min-height:420px}.col h3{font-size:var(--fs-md);display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--esp-3)}.col h3 span{min-width:24px;padding:0 7px;border-radius:var(--radio-pildora);background:var(--marca-superficie);font-size:var(--fs-sm);text-align:center}
.op{background:var(--marca-superficie);border-radius:var(--radio-md);padding:var(--esp-3);margin-bottom:var(--esp-2);box-shadow:inset 0 3px 0 var(--marca-secundario),var(--marca-sombra-1);font-size:var(--fs-md);cursor:grab}.op.sel{outline:2px solid var(--marca-primario)}.op{position:relative}.op-mover{position:absolute;right:6px;top:6px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:var(--radio-sm);background:none;color:var(--marca-texto-suave);cursor:pointer}.op-mover:hover{background:var(--marca-primario-suave);color:var(--marca-primario)}.op b{padding-right:34px;display:block}
.manuales{margin-bottom:var(--esp-6)}.manuales .fila-tit{margin:0}.manuales-lista{list-style:none;margin:var(--esp-3) 0 0;padding:0}.manuales-lista li{display:grid;grid-template-columns:44px 1fr auto auto;gap:var(--esp-3);align-items:center;padding:var(--esp-3);border:1px solid var(--marca-borde);border-radius:var(--radio-md);margin-top:var(--esp-2)}.manuales-lista li>span:nth-child(2){display:flex;flex-direction:column}.manuales-lista li.on{border:2px solid var(--marca-primario);background:var(--marca-secundario-suave)}.manual-iso{display:grid;place-items:center;height:40px;color:var(--marca-primario)}.manual-iso img,.manual-iso svg{max-height:36px;max-width:40px}.manual-aplicado{margin:0}.manuales-lista li:not(.on) .manual-aplicado,.manuales-lista li.on .manual-aplicar{display:none}.editando{margin:0 0 var(--esp-3)}
.marca-cols{display:grid;grid-template-columns:1fr 1.2fr;gap:var(--esp-6)}.panel{background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);padding:var(--esp-5)}.panel h2:first-child{margin-top:0}
.logos{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--esp-3)}.logo-caja{border:2px dashed var(--marca-borde-campo);border-radius:var(--radio-md);padding:var(--esp-4);text-align:center;font-size:var(--fs-md)}.logo-caja.oscuro{background:var(--marca-primario);color:var(--marca-sobre-primario)}
.colores{display:grid;grid-template-columns:1fr 1fr;gap:var(--esp-3)}.colores label{display:grid;grid-template-columns:36px 1fr;gap:4px var(--esp-2);align-items:center}.colores input{grid-column:2}.muestra{width:36px;height:36px;border-radius:var(--radio-sm);border:1px solid var(--marca-borde-campo);grid-row:span 2}
.campos2{display:grid;grid-template-columns:1fr 1fr;gap:0 var(--esp-3)}.check{display:flex;gap:var(--esp-2);align-items:center;font-weight:400}.check input{width:20px;min-height:20px}
.preview{border:1px solid var(--marca-borde);border-radius:var(--radio-md);overflow:hidden;margin-top:var(--esp-3);background:var(--marca-fondo)}.preview .cab{padding:0 var(--esp-4)}.preview .bloque{padding:var(--esp-4)}.preview .cab nav{display:none}
.pwa-escena{display:flex;gap:var(--esp-12);justify-content:center;padding:var(--esp-8);background:#E5E7EB;min-height:calc(100vh - 56px)}
.telefono{width:375px;height:780px;border:12px solid #111827;border-radius:40px;background:var(--marca-fondo);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.25)}
.tel-cab{display:flex;justify-content:space-between;align-items:center;padding:var(--esp-4);background:var(--marca-cabecera-fondo);color:var(--marca-cabecera-texto);border-bottom:1px solid var(--marca-borde);font-weight:var(--peso-semi)}.tel-cab .logo::before{font-size:var(--fs-lg)}
.tel-cuerpo{flex:1;overflow:auto;padding:var(--esp-4)}.tel-cuerpo h2{margin-top:0}.tel-acciones{margin-top:var(--esp-4)}
.tel-nav{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--marca-borde);background:var(--marca-superficie)}.tel-nav a{min-height:60px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:var(--fs-sm);color:var(--marca-texto-suave);text-decoration:none}.tel-nav a.on{color:var(--marca-primario);font-weight:700;box-shadow:inset 0 3px 0 var(--marca-primario)}
.desarrollado{opacity:.85}
.sin-margen{margin:0}.panel-cols{display:grid;grid-template-columns:1.4fr 1fr;gap:var(--esp-5);margin-bottom:var(--esp-5)}.panel-cols .panel h2,main>.panel h2{margin-top:0}
.tareas,.hoy,.historial{list-style:none;margin:0;padding:0}.tareas li{display:grid;grid-template-columns:110px 1fr auto;gap:var(--esp-3);align-items:center;padding:var(--esp-3) 0;border-top:1px solid var(--marca-borde-suave)}.tareas li:first-child{border-top:0}.tareas .estado{margin:0;justify-self:start}
.hoy li{display:grid;grid-template-columns:56px 1fr;gap:var(--esp-3);padding:var(--esp-3) 0;border-top:1px solid var(--marca-borde-suave)}.hoy li:first-child{border-top:0}.hoy b{color:var(--marca-titulo)}
.embudo{display:grid;gap:var(--esp-2)}.etapa{display:grid;grid-template-columns:120px 1fr 40px;gap:var(--esp-3);align-items:center;font-size:var(--fs-md)}.etapa b{text-align:right}.barra{height:14px;background:var(--marca-columna);border-radius:var(--radio-pildora);overflow:hidden}.barra i{display:block;height:100%;background:var(--marca-primario);border-radius:inherit}
.leyenda{display:flex;gap:var(--esp-4);margin-bottom:var(--esp-3);font-size:var(--fs-md)}.ev-tipo{display:inline-flex;align-items:center;gap:6px}.ev-tipo i{width:12px;height:12px;border-radius:3px}
.ev-tipo.visita i,.ev.visita{background:var(--marca-primario-suave);border-left-color:var(--marca-primario)}.ev-tipo.tasacion i,.ev.tasacion{background:var(--marca-secundario-suave);border-left-color:var(--marca-secundario-texto)}.ev-tipo.firma i,.ev.firma{background:var(--estado-exito-suave);border-left-color:var(--estado-exito)}
.ev-tipo.visita i{background:var(--marca-primario)}.ev-tipo.tasacion i{background:var(--marca-secundario-texto)}.ev-tipo.firma i{background:var(--estado-exito)}
.semana{display:grid;grid-template-columns:56px repeat(6,minmax(120px,1fr));background:var(--marca-superficie);border:1px solid var(--marca-borde);border-radius:var(--radio-lg);overflow:hidden}
.horas{padding-top:40px}.horas span{display:block;height:56px;font-size:var(--fs-sm);color:var(--marca-texto-suave);text-align:right;padding-right:8px;transform:translateY(-8px)}
.dia{border-left:1px solid var(--marca-borde-suave)}.dia h3{height:40px;display:grid;place-items:center;font-size:var(--fs-md);border-bottom:1px solid var(--marca-borde)}.dia.hoy h3{background:var(--marca-primario);color:var(--marca-sobre-primario)}
.dia-cuerpo{position:relative;height:560px;background:repeating-linear-gradient(to bottom,transparent 0 55px,var(--marca-borde-suave) 55px 56px)}
.ev{position:absolute;left:4px;right:4px;border:0;border-left:4px solid;border-radius:var(--radio-sm);padding:4px 6px;text-align:left;font:inherit;font-size:var(--fs-sm);color:var(--marca-texto);cursor:pointer;overflow:hidden;display:flex;flex-direction:column;line-height:1.3}.ev b{font-weight:var(--peso-semi)}
.personas-cols{display:grid;grid-template-columns:1fr 320px;gap:var(--esp-5);align-items:start}.tabla tr.sel td{background:var(--marca-primario-suave)}
.ficha-persona h3{font-size:var(--fs-md);margin:var(--esp-5) 0 var(--esp-2)}.ficha-persona p{margin:0}.ficha-persona .acciones{margin-top:var(--esp-3)}.avatar.grande{width:48px;height:48px;font-size:var(--fs-lg)}
.historial li{padding:var(--esp-2) 0 var(--esp-2) var(--esp-4);border-left:2px solid var(--marca-borde);font-size:var(--fs-md)}.historial b{display:block}

@media (max-width:900px){.marco-nota{display:none}.panel-cols,.personas-cols{grid-template-columns:1fr}.tareas li{grid-template-columns:1fr}.semana{grid-template-columns:48px repeat(6,120px);overflow-x:auto}.hero{grid-template-columns:1fr}.hero-txt{padding:var(--esp-8) var(--esp-5)}.hero-mapa{min-height:320px}.hero-mapa .mapa{border-left:0;border-top:1px solid var(--marca-borde)}
.g3,.g2,.lista-mapa,.ficha-cols,.marca-cols{grid-template-columns:1fr}.marca-cols{grid-template-columns:minmax(0,1fr)}.marca-cols>*,.manuales{min-width:0}.manuales-lista li{grid-template-columns:40px 1fr;row-gap:var(--esp-2)}.manuales-lista li .btn,.manuales-lista li .estado{grid-column:2;justify-self:start}.manuales .fila-tit{flex-wrap:wrap;gap:var(--esp-2)}.app{grid-template-columns:1fr}.lateral{display:none}.cab nav{display:none}.cab{padding:0 var(--esp-5)}.datos{grid-template-columns:repeat(3,1fr)}.banda{flex-direction:column;align-items:flex-start}.pwa-escena{flex-wrap:wrap}
.hero-txt,.buscador{min-width:0;max-width:100%}.cab-der .con-ic{display:none}.campos{grid-template-columns:1fr}.marco-marca{margin-left:0!important}.marco nav{display:none}
.cab{gap:var(--esp-3)}.cab .logo img{height:30px}.cab-der{gap:var(--esp-2)}.seg{display:flex;width:100%}.seg button{flex:1;padding:8px 6px}
main{overflow-x:auto}.barra-filtros .der{margin-left:0;flex-wrap:wrap}.logos,.colores,.campos2{grid-template-columns:1fr}}
`;

const JS = `
const CONF=${JSON.stringify(Object.fromEntries(Object.entries(MARCAS).map(([k, [, m]]) => [k, m])))};
const LOGO_BL='${LOGO_BLANCO}',LOGO_IS='${LOGO_ISO}';
const LOGOS=${JSON.stringify(LOGOS_EJEMPLO)};
function logoHtml(k,v){if(k==='vectixia')return '<img src="'+(v==='negativo'?LOGO_BL:v==='isotipo'?LOGO_IS:LOGO)+'" alt="VectixIA">';const L=LOGOS[k],c=v==='negativo'?'#fff':'var(--marca-primario)';return v==='isotipo'?'<svg viewBox="0 0 48 52" style="color:'+c+'" role="img" aria-label="'+MARCAS[k]+'">'+L.simbolo+'</svg>':'<svg viewBox="0 0 '+L.ancho+' 52" style="color:'+c+'" role="img" aria-label="'+MARCAS[k]+'">'+L.simbolo+L.texto+'</svg>'}
const LOGO='${LOGO_COLOR}';
const MARCAS=${JSON.stringify(Object.fromEntries(Object.entries(MARCAS).map(([k, [n]]) => [k, n])))};
function ir(id){if(!document.getElementById('p-'+id))id='inicio';document.querySelectorAll('.pantalla').forEach(p=>p.classList.toggle('on',p.id==='p-'+id));document.querySelectorAll('.marco [data-ir]').forEach(b=>b.classList.toggle('on',b.dataset.ir===id));if(location.hash.slice(1)!==id)history.pushState(null,'','#'+id);scrollTo(0,0)}
function marca(k){document.body.dataset.marca=k;document.getElementById('sel-marca').value=k;document.querySelectorAll('[data-campo]').forEach(e=>e.value=CONF[k][e.dataset.campo]);document.querySelectorAll('[data-variante]').forEach(e=>e.innerHTML=logoHtml(e.dataset.de||k,e.dataset.variante));document.querySelectorAll('[data-manual]').forEach(e=>e.classList.toggle('on',e.dataset.manual===k));document.querySelectorAll('[data-nombre]').forEach(e=>{if(e.classList.contains('logo')){e.dataset.texto='';e.innerHTML=logoHtml(k,e.closest('.cab,.tel-cab')&&getComputedStyle(document.body).getPropertyValue('--marca-cabecera-logo').trim()==='negativo'?'negativo':'principal')}else e.textContent=MARCAS[k]});
  const cs=getComputedStyle(document.body);document.querySelectorAll('[data-hex]').forEach(i=>i.value=cs.getPropertyValue(i.dataset.hex).trim());
  document.getElementById('aviso-contraste').style.display=k==='vectixia'||k==='bordo'?'inline-flex':'none'}
addEventListener('popstate',()=>ir(location.hash.slice(1)||'inicio'));
document.addEventListener('click',e=>{const a=e.target.closest('a[href="#"]');if(a)e.preventDefault();const b=e.target.closest('.seg button');if(b){b.parentNode.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)})}const f=e.target.closest('.filtro');if(f){const on=f.getAttribute('aria-pressed')!=='true';f.setAttribute('aria-pressed',on);f.classList.toggle('on',on)}});
addEventListener('DOMContentLoaded',()=>{const q=new URLSearchParams(location.search);marca(q.get('marca')||'vectixia');ir(location.hash.slice(1)||'inicio')});
`;

const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>VectixIA Inmora · Bocetos de pantallas (Fase 0)</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700&family=Montserrat:wght@600;700&family=Lato:wght@400;700&family=Roboto:wght@400;500;600;700&family=Open+Sans:wght@400;600;700&display=swap">
<style>:root{--fuente-inter:'Inter';--fuente-sora:'Sora';--fuente-montserrat:'Montserrat';--fuente-lato:'Lato';--fuente-roboto:'Roboto';--fuente-open-sans:'Open Sans'}
${tokensCss}
${CSS}</style><script>${JS}</script></head><body>
<div class="marco"><div class="marco-fila"><img class="marco-logo" src="${LOGO_BLANCO}" alt="VectixIA"><b>Inmora · Bocetos (Fase 0)</b><span class="marco-nota">Barra fija solo para navegar los bocetos. No es parte del sistema: lo de abajo es lo que ve cada inmobiliaria.</span>
<label class="marco-marca">Marca <select id="sel-marca" onchange="marca(this.value)">${Object.entries(MARCAS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div>
<nav class="marco-fila">${P.map(([id, t], i) => `<button data-ir="${id}" onclick="ir('${id}')">${i + 1} · ${t}</button>`).join('')}</nav></div>
${P.map(([id, , c]) => `<div class="pantalla" id="p-${id}">${c}</div>`).join('\n')}
</body></html>`;

writeFileSync(new URL('./pantallas.html', import.meta.url), html);
console.log(`pantallas.html generado: ${P.length} pantallas, ${Object.keys(MARCAS).length} marcas`);
