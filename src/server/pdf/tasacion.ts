import 'server-only';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { Tema } from '@/dominio/tema';
import { NOMBRE_OPERACION_TASACION, plata, type Comparable, type DetalleTasacion, type ResultadoAcm } from '@/dominio/tasaciones';
import { fechaAr, horaAr } from '@/dominio/agenda';

// Informe de tasación en PDF con la marca aplicada: logo, colores y fuentes del manual (archivos
// de public/fonts). Solo datos que el propietario puede ver: los comparables de la cartera salen con
// la zona, nunca con la dirección exacta.

const MM = 72 / 25.4;
const MARGEN = 18 * MM;

export interface DatosInforme {
  tema: Tema;
  logo: Buffer | null;
  t: DetalleTasacion;
  acm: ResultadoAcm;
  generadoPor: string;
  ahora: Date;
}

const carpetaFuentes = () => path.join(/* turbopackIgnore: true */ process.cwd(), 'public', 'fonts');
const fecha = (d: Date) => fechaAr(d).split('-').reverse().join('/');
const m2 = (n: number | null) => (n === null ? '—' : `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })} m²`);

function fuentes(tema: Tema): { titulo: string; tituloSemi: string; texto: string; textoSemi: string } {
  const de = (clave: string) => tema.fuentes.find((f) => f.clave === clave) ?? tema.fuentes[0];
  const t = de(tema.marca.fuenteTitulos);
  const x = de(tema.marca.fuenteTexto);
  const ruta = (archivo: string | undefined) => (archivo && /^[\w.-]+\.ttf$/.test(archivo) ? path.join(carpetaFuentes(), archivo) : null);
  return {
    titulo: ruta(t?.negrita) ?? 'Helvetica-Bold',
    tituloSemi: ruta(t?.semi) ?? 'Helvetica-Bold',
    texto: ruta(x?.regular) ?? 'Helvetica',
    textoSemi: ruta(x?.semi) ?? 'Helvetica-Bold',
  };
}

export async function informeTasacion(d: DatosInforme): Promise<Buffer> {
  const { tema, t, acm } = d;
  const color = { primario: tema.marca.colorPrimario, secundario: tema.marca.colorSecundario, texto: tema.marca.colorTexto, suave: '#E2E8F0', fondo: '#F8FAFC' };
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGEN, bottom: MARGEN + 16, left: MARGEN, right: MARGEN },
    bufferPages: true,
    info: { Title: `Informe de tasación ${t.propiedad.codigo}`, Author: tema.nombreComercial, Subject: 'Tasación por análisis comparativo de mercado', Creator: 'VectixIA Inmora' },
  });
  const f = fuentes(tema);
  for (const [nombre, archivo] of Object.entries(f)) if (archivo.endsWith('.ttf')) doc.registerFont(nombre, archivo);
  const usar = (k: keyof typeof f) => (f[k].endsWith('.ttf') ? k : f[k]);

  const partes: Buffer[] = [];
  doc.on('data', (b: Buffer) => partes.push(b));
  const fin = new Promise<Buffer>((ok, mal) => {
    doc.on('end', () => ok(Buffer.concat(partes)));
    doc.on('error', mal);
  });

  const ancho = doc.page.width - MARGEN * 2;
  const izq = MARGEN;

  // ── Cabecera ──
  let y = MARGEN;
  if (d.logo) {
    try {
      doc.image(d.logo, izq, y, { fit: [150, 40] });
    } catch {
      doc.font(usar('titulo')).fontSize(16).fillColor(color.primario).text(tema.nombreComercial, izq, y);
    }
  } else {
    doc.font(usar('titulo')).fontSize(16).fillColor(color.primario).text(tema.nombreComercial, izq, y);
  }
  doc.font(usar('texto')).fontSize(9).fillColor(color.texto).text(`Emitido el ${fecha(d.ahora)}`, izq, y + 4, { width: ancho, align: 'right' });
  y += 52;
  doc.rect(izq, y, ancho, 3).fill(color.secundario);
  y += 16;
  doc.font(usar('titulo')).fontSize(22).fillColor(color.primario).text('Informe de tasación', izq, y);
  y = doc.y + 2;
  doc.font(usar('texto')).fontSize(11).fillColor(color.texto).text(`${t.propiedadDatos.tipo} · ${t.direccion} · ${t.zona}`, izq, y, { width: ancho });
  y = doc.y + 14;

  // ── Valores ──
  const caja = (x: number, w: number, etiqueta: string, valor: string, destacado: boolean) => {
    doc.roundedRect(x, y, w, 62, 6).fill(destacado ? color.primario : color.fondo);
    if (!destacado) doc.roundedRect(x, y, w, 62, 6).lineWidth(1).stroke(color.suave);
    doc.font(usar('textoSemi')).fontSize(9).fillColor(destacado ? '#FFFFFF' : color.texto).text(etiqueta, x + 10, y + 10, { width: w - 20 });
    doc.font(usar('titulo')).fontSize(destacado ? 17 : 14).fillColor(destacado ? '#FFFFFF' : color.primario).text(valor, x + 10, y + 28, { width: w - 20 });
  };
  const hay = t.valorMinimo !== null && t.valorSugerido !== null && t.valorMaximo !== null;
  const sep = 10;
  const w3 = (ancho - sep * 2) / 3;
  caja(izq, w3, 'Valor mínimo', hay ? plata(t.valorMinimo!, t.moneda) : '—', false);
  caja(izq + w3 + sep, w3, `Valor sugerido (${NOMBRE_OPERACION_TASACION[t.operacion].toLowerCase()})`, hay ? plata(t.valorSugerido!, t.moneda) : '—', true);
  caja(izq + (w3 + sep) * 2, w3, 'Valor máximo', hay ? plata(t.valorMaximo!, t.moneda) : '—', false);
  y += 78;

  const titulo = (texto: string) => {
    if (y > doc.page.height - MARGEN - 120) {
      doc.addPage();
      y = MARGEN;
    }
    doc.font(usar('tituloSemi')).fontSize(13).fillColor(color.primario).text(texto, izq, y);
    y = doc.y + 6;
  };
  const parrafo = (texto: string, tam = 10) => {
    doc.font(usar('texto')).fontSize(tam).fillColor(color.texto).text(texto, izq, y, { width: ancho, lineGap: 2 });
    y = doc.y + 10;
  };

  // ── La propiedad ──
  titulo('La propiedad');
  const p = t.propiedadDatos;
  const datos: [string, string][] = [
    ['Tipo', p.tipo],
    ['Ubicación', `${t.direccion} · ${t.zona}`],
    ['Superficie cubierta', m2(p.supCubierta)],
    ['Superficie semicubierta', m2(p.supSemicubierta)],
    ['Superficie total', m2(p.supTotal)],
    ['Superficie de referencia', m2(t.supReferencia)],
    ['Ambientes / dormitorios / baños', [p.ambientes, p.dormitorios, p.banos].map((x) => x ?? '—').join(' / ')],
    ['Cocheras', p.cocheras === null ? '—' : String(p.cocheras)],
    ['Antigüedad', p.antiguedad === null ? '—' : p.antiguedad === 0 ? 'A estrenar' : `${p.antiguedad} años`],
    ['Estado de conservación', p.conservacion ?? '—'],
  ];
  const col = ancho / 2;
  datos.forEach(([k, v], i) => {
    const x = izq + (i % 2) * col;
    if (i % 2 === 0 && i > 0) y += 26;
    doc.font(usar('texto')).fontSize(8.5).fillColor(color.texto).text(k, x, y, { width: col - 10 });
    doc.font(usar('textoSemi')).fontSize(10).fillColor(color.primario).text(v, x, y + 10, { width: col - 10 });
  });
  y += 40;
  if (t.fechaVisita) parrafo(`Visita de tasación: ${fecha(new Date(t.fechaVisita))} a las ${horaAr(new Date(t.fechaVisita))}${t.tasador ? `, a cargo de ${t.tasador.nombre}` : ''}.`, 9.5);

  // ── Comparables ──
  titulo('Comparables de mercado');
  const cols = [
    { k: 'Comparable', w: 0.34 },
    { k: 'Sup. cub.', w: 0.12 },
    { k: 'Precio', w: 0.17 },
    { k: `${t.moneda === 'USD' ? 'USD' : '$'}/m²`, w: 0.12 },
    { k: 'Ajuste', w: 0.1 },
    { k: 'Ajustado', w: 0.15 },
  ].map((c) => ({ ...c, w: c.w * ancho }));
  const fila = (valores: string[], cabecera: boolean, gris: boolean) => {
    // La descripción puede ocupar varias líneas: la fila crece con ella.
    doc.font(usar(cabecera ? 'textoSemi' : 'texto')).fontSize(8.5);
    const alto = Math.max(22, Math.ceil(doc.heightOfString(valores[0] ?? '', { width: cols[0]!.w - 10 })) + 13);
    if (y + alto > doc.page.height - MARGEN - 30) {
      doc.addPage();
      y = MARGEN;
    }
    if (cabecera) doc.rect(izq, y, ancho, alto).fill(color.primario);
    else if (gris) doc.rect(izq, y, ancho, alto).fill(color.fondo);
    let x = izq;
    valores.forEach((v, i) => {
      doc
        .font(usar(cabecera ? 'textoSemi' : 'texto'))
        .fontSize(8.5)
        .fillColor(cabecera ? '#FFFFFF' : color.texto)
        .text(v, x + 5, y + 7, i === 0 ? { width: cols[i]!.w - 10, align: 'left' } : { width: cols[i]!.w - 10, align: 'right', lineBreak: false, ellipsis: true });
      x += cols[i]!.w;
    });
    y += alto;
  };
  fila(cols.map((c) => c.k), true, false);
  const nombreComparable = (c: Comparable) =>
    c.propiedadId ? `${c.descripcion}${c.esCierre ? ' (cierre)' : ''}` : `${c.descripcion}${c.direccion ? ` · ${c.direccion}` : ''}${c.esCierre ? ' (cierre)' : ''}`;
  const unidad = (n: number | null) => (n === null ? '—' : Math.round(n).toLocaleString('es-AR'));
  t.comparables.forEach((c, i) => {
    const r = acm.filas.find((x) => x.id === c.id);
    fila(
      [nombreComparable(c), m2(c.supCubierta), plata(c.precio, c.moneda), unidad(r?.porM2 ?? null), c.ajustePct ? `${c.ajustePct > 0 ? '+' : ''}${c.ajustePct}%` : '—', r?.excluido ? 'No usado' : unidad(r?.ajustado ?? null)],
      false,
      i % 2 === 1,
    );
  });
  if (!t.comparables.length) parrafo('Sin comparables cargados.', 9.5);
  y += 8;
  const fuentesUsadas = [...new Set(t.comparables.map((c) => c.fuente).filter(Boolean))].join(', ');
  if (fuentesUsadas) parrafo(`Fuentes: ${fuentesUsadas}.`, 8.5);
  if (acm.porM2) {
    parrafo(
      `Valor por m² ajustado (${acm.usados} ${acm.usados === 1 ? 'comparable' : 'comparables'}): mínimo ${unidad(acm.porM2.minimo)}, primer cuartil ${unidad(acm.porM2.p25)}, mediana ${unidad(acm.porM2.mediana)}, tercer cuartil ${unidad(acm.porM2.p75)}, máximo ${unidad(acm.porM2.maximo)}${t.tipoCambio && t.comparables.some((c) => c.moneda !== t.moneda) ? `. Conversión con dólar MEP a $ ${t.tipoCambio.toLocaleString('es-AR')}` : ''}.`,
      9.5,
    );
  }

  // ── Metodología y conclusiones ──
  titulo('Metodología');
  parrafo(
    'Análisis comparativo de mercado. Cada comparable se expresa por metro cuadrado cubierto y se ajusta por sus diferencias con la propiedad (ubicación, estado, piso, amenities, precio de oferta o de cierre). El valor sugerido surge de la mediana de los valores ajustados aplicada a la superficie de referencia (cubierta más la mitad de la semicubierta); el mínimo y el máximo, del primer y el tercer cuartil. Los valores finales pueden incluir el criterio profesional del tasador.',
    9.5,
  );
  if (t.conclusiones) {
    titulo('Conclusiones');
    parrafo(t.conclusiones);
  }
  if (t.valorPretendido !== null && hay) {
    const dif = ((t.valorPretendido - t.valorSugerido!) / t.valorSugerido!) * 100;
    parrafo(`Valor pretendido por el propietario: ${plata(t.valorPretendido, t.moneda)} (${dif >= 0 ? '+' : ''}${dif.toFixed(1).replace('.', ',')}% respecto del sugerido).`, 9.5);
  }
  parrafo(
    `Este informe es una opinión de valor a la fecha de emisión, basada en la información disponible y en la inspección de la propiedad. No constituye una tasación judicial ni bancaria. Preparado por ${t.tasador?.nombre ?? d.generadoPor} para ${t.propietario?.nombre ?? 'el propietario'}.`,
    8.5,
  );

  // ── Pie en cada página ──
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(paginas.start + i);
    // Sin margen inferior mientras se escribe el pie: si no, pdfkit agrega una página en blanco.
    doc.page.margins.bottom = 0;
    const yPie = doc.page.height - MARGEN + 2;
    doc.rect(izq, yPie - 6, ancho, 0.5).fill(color.suave);
    doc.font(usar('texto')).fontSize(8).fillColor(color.texto);
    doc.text(`${tema.nombreComercial} · Informe de tasación ${t.propiedad.codigo}`, izq, yPie, { width: ancho / 2, lineBreak: false });
    doc.text(`Página ${i + 1} de ${paginas.count}`, izq + ancho / 2, yPie, { width: ancho / 2, align: 'right', lineBreak: false });
  }
  doc.end();
  return fin;
}
