import 'server-only';
import PDFDocument from 'pdfkit';
import { fechaAr } from '@/dominio/agenda';
import { firmaMatriculado, whatsappLegible } from '@/dominio/inmobiliaria';
import { caracteristicasFicha, expensasFicha, NOMBRE_ESTADO_PORTAL, type FichaPortal } from '@/dominio/portal-busqueda';
import { NOMBRE_OPERACION, precioTexto } from '@/dominio/propiedades';
import type { Tema } from '@/dominio/tema';
import { generarTokens } from '@/dominio/tokens-marca';
import { aBuffer, MM, registrarFuentes } from './base';

// Ficha de la propiedad en PDF, para mandar o imprimir. Sale de los mismos datos que la ficha del
// portal: nunca la dirección exacta, el propietario ni el captador.

const MARGEN = 16 * MM;
const PIE = 46;
/** Proporción de las fotos (ancho / alto): se recortan antes de llegar acá. */
export const PROPORCION_PORTADA = 2.2;
export const PROPORCION_FOTO = 3 / 2;

export interface DatosFichaPdf {
  tema: Tema;
  logo: Buffer | null;
  f: FichaPortal;
  contacto: { telefono: string | null; whatsapp: string | null; email: string | null; textoLegal: string | null };
  /** Corredor matriculado que figura en los documentos. */
  matriculado: { nombre: string; matricula: string; colegio: string | null } | null;
  /** JPG ya recortados. */
  portada: Buffer | null;
  fotos: Buffer[];
  planos: Buffer[];
  /** Dirección de la ficha en el portal y su QR (PNG). */
  enlace: string | null;
  qr: Buffer | null;
  ahora: Date;
}

/** Las fuentes de la marca no tienen emojis: saldrían como cuadraditos. */
export const sinEmojis = (s: string) =>
  s
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}‍️⃣]/gu, (c) => ('©®™'.includes(c) ? c : ''))
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+/gm, '')
    .trim();

export async function fichaPdf(d: DatosFichaPdf): Promise<Buffer> {
  const { tema, f } = d;
  const tk = generarTokens(tema.marca);
  const color = {
    primario: tk['--marca-primario']!,
    sobrePrimario: tk['--marca-sobre-primario']!,
    secundario: tk['--marca-secundario']!,
    texto: tk['--marca-texto']!,
    borde: tk['--marca-borde']!,
    suave: tk['--marca-primario-suave']!,
  };
  const titulo = sinEmojis(f.titulo);
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGEN, bottom: MARGEN + PIE, left: MARGEN, right: MARGEN },
    bufferPages: true,
    lang: 'es-AR',
    info: { Title: `${titulo} (${f.codigo})`, Author: tema.nombreComercial, Subject: 'Ficha de la propiedad', Creator: 'VectixIA Inmora' },
  });
  const usar = registrarFuentes(doc, tema);
  const fin = aBuffer(doc);

  const izq = MARGEN;
  const ancho = doc.page.width - MARGEN * 2;
  const abajo = doc.page.height - MARGEN - PIE;
  let y = MARGEN;

  /** Si lo que sigue no entra entero, pasa a otra página. */
  const reservar = (alto: number) => {
    if (y + alto <= abajo) return;
    doc.addPage();
    y = MARGEN;
  };
  const seccion = (texto: string, altoMinimo: number) => {
    reservar(26 + altoMinimo);
    doc.font(usar('tituloSemi')).fontSize(13).fillColor(color.primario).text(texto, izq, y);
    y = doc.y + 5;
  };

  // ── Cabecera ──
  const nombre = () => doc.font(usar('titulo')).fontSize(16).fillColor(color.primario).text(tema.nombreComercial, izq, y + 6, { width: ancho - 130 });
  if (d.logo) {
    try {
      doc.image(d.logo, izq, y, { fit: [160, 34] });
    } catch {
      nombre();
    }
  } else nombre();
  doc.font(usar('textoSemi')).fontSize(11).fillColor(color.primario).text(f.codigo, izq + ancho - 120, y + 10, { width: 120, align: 'right' });
  y += 42;
  doc.rect(izq, y, ancho, 3).fill(color.secundario);
  y += 13;

  // ── Portada ──
  if (d.portada) {
    const alto = ancho / PROPORCION_PORTADA;
    doc.save().roundedRect(izq, y, ancho, alto, 6).clip().image(d.portada, izq, y, { width: ancho, height: alto }).restore();
    y += alto + 12;
  }

  // ── Operación, título, ubicación y precio; a la derecha, el QR ──
  const anchoQr = d.qr ? 84 : 0;
  const anchoTexto = ancho - (d.qr ? anchoQr + 18 : 0);
  const arriba = y;
  if (d.qr) {
    doc.image(d.qr, izq + ancho - anchoQr, y, { width: anchoQr });
    doc.font(usar('texto')).fontSize(8).fillColor(color.texto).text('Escaneá para ver la ficha completa', izq + ancho - anchoQr, y + anchoQr + 3, { width: anchoQr, align: 'center' });
  }
  const bajoQr = d.qr ? doc.y : y;

  let x = izq;
  doc.font(usar('textoSemi')).fontSize(9);
  const etiqueta = (t: string, llena: boolean) => {
    const w = doc.widthOfString(t) + 16;
    if (llena) doc.roundedRect(x, y, w, 18, 9).fill(color.primario);
    else doc.roundedRect(x + 0.5, y + 0.5, w - 1, 17, 8.5).lineWidth(1).stroke(color.primario);
    doc.fillColor(llena ? color.sobrePrimario : color.primario).text(t, x + 8, y + 4.5, { lineBreak: false });
    x += w + 6;
  };
  for (const o of f.operaciones) etiqueta(NOMBRE_OPERACION[o.operacion], true);
  const estado = NOMBRE_ESTADO_PORTAL[f.estado];
  if (estado) etiqueta(estado, false);
  y += 25;
  doc.font(usar('titulo')).fontSize(19).fillColor(color.primario).text(titulo, izq, y, { width: anchoTexto });
  y = doc.y + 2;
  doc
    .font(usar('texto'))
    .fontSize(10.5)
    .fillColor(color.texto)
    .text(`${f.ubicacion}${f.ubicacionPublica === 'exacta' ? '' : ' (ubicación aproximada)'}`, izq, y, { width: anchoTexto });
  y = doc.y + 8;
  for (const o of f.operaciones) {
    const precio = precioTexto(o);
    doc.font(usar('titulo')).fontSize(17).fillColor(color.primario).text(precio, izq, y, { width: anchoTexto });
    const sigue = doc.y;
    if (f.operaciones.length > 1) {
      const despues = izq + doc.widthOfString(precio) + 8;
      doc.font(usar('texto')).fontSize(10).fillColor(color.texto).text(NOMBRE_OPERACION[o.operacion].toLowerCase(), despues, y + 8, { lineBreak: false });
    }
    y = sigue;
    if (o.condiciones) {
      doc.font(usar('texto')).fontSize(9.5).fillColor(color.texto).text(sinEmojis(o.condiciones), izq, y, { width: anchoTexto });
      y = doc.y;
    }
    y += 2;
  }
  const expensas = expensasFicha(f);
  if (expensas) {
    doc.font(usar('texto')).fontSize(10).fillColor(color.texto).text(expensas, izq, y, { width: anchoTexto });
    y = doc.y;
  }
  y = Math.max(y, bajoQr, arriba) + 14;

  // ── Características ──
  const datos = caracteristicasFicha(f);
  if (datos.length) {
    const COLS = 4;
    const alto = 31;
    const filas = Math.ceil(datos.length / COLS);
    reservar(filas * alto + 12);
    doc.roundedRect(izq, y, ancho, filas * alto + 12, 6).fill(color.suave);
    const w = (ancho - 20) / COLS;
    datos.forEach(([k, v], i) => {
      const cx = izq + 12 + (i % COLS) * w;
      const cy = y + 10 + Math.floor(i / COLS) * alto;
      doc.font(usar('texto')).fontSize(8.5).fillColor(color.texto).text(k, cx, cy, { width: w - 8, lineBreak: false, ellipsis: true });
      doc.font(usar('textoSemi')).fontSize(10.5).fillColor(color.primario).text(String(v), cx, cy + 11, { width: w - 8, height: 14, lineBreak: false, ellipsis: true });
    });
    y += filas * alto + 26;
  }

  // ── Descripción y comodidades ──
  const parrafo = (texto: string) => {
    doc.font(usar('texto')).fontSize(10).fillColor(color.texto).text(texto, izq, y, { width: ancho, lineGap: 2.5 });
    y = doc.y + 12;
  };
  const descripcion = f.descripcion ? sinEmojis(f.descripcion).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n') : '';
  if (descripcion) {
    seccion('Descripción', 40);
    parrafo(descripcion);
  }
  if (f.amenities.length) {
    seccion('Comodidades', 20);
    parrafo(`${f.amenities.map((a) => a.nombre).join(', ')}.`);
  }

  // ── Fotos (de a dos) y planos ──
  if (d.fotos.length) {
    const sep = 10;
    const w = (ancho - sep) / 2;
    const h = w / PROPORCION_FOTO;
    seccion('Fotos', h);
    d.fotos.forEach((foto, i) => {
      if (i % 2 === 0) reservar(h);
      const fx = izq + (i % 2) * (w + sep);
      doc.save().roundedRect(fx, y, w, h, 5).clip().image(foto, fx, y, { width: w, height: h }).restore();
      if (i % 2 === 1 || i === d.fotos.length - 1) y += h + sep;
    });
    y += 6;
  }
  if (d.planos.length) {
    const alto = 260;
    seccion(d.planos.length === 1 ? 'Plano' : 'Planos', alto);
    for (const plano of d.planos) {
      reservar(alto);
      doc.image(plano, izq, y, { fit: [ancho, alto], align: 'center', valign: 'center' });
      y += alto + 12;
    }
  }

  // ── Aviso legal ──
  const legal = [`Información al ${fechaAr(d.ahora).split('-').reverse().join('/')}, sujeta a cambios sin aviso. Las medidas son aproximadas.`, d.contacto.textoLegal].filter(Boolean).join(' ');
  doc.font(usar('texto')).fontSize(8);
  reservar(doc.heightOfString(legal, { width: ancho }));
  doc.fillColor(color.texto).text(legal, izq, y, { width: ancho });

  // ── Contacto en el pie de cada página ──
  const c = d.contacto;
  const contacto = [c.telefono && `Tel. ${c.telefono}`, c.whatsapp && `WhatsApp ${whatsappLegible(c.whatsapp)}`, c.email].filter(Boolean).join('   ');
  const m = d.matriculado;
  const firma = [tema.nombreComercial, m && firmaMatriculado(m)].filter(Boolean).join('. ');
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(paginas.start + i);
    // Sin margen inferior mientras se escribe el pie: si no, pdfkit agrega una página en blanco.
    doc.page.margins.bottom = 0;
    const yPie = doc.page.height - MARGEN - 26;
    doc.rect(izq, yPie - 8, ancho, 0.75).fill(color.borde);
    const linea = { width: ancho - 70, height: 12, lineBreak: false, ellipsis: true } as const;
    doc.font(usar('textoSemi')).fontSize(9.5).fillColor(color.primario).text(contacto || firma, izq, yPie, linea);
    if (contacto) doc.font(usar('texto')).fontSize(8.5).fillColor(color.texto).text(firma, izq, yPie + 14, linea);
    doc.font(usar('texto')).fontSize(8.5).fillColor(color.texto).text(`${i + 1} de ${paginas.count}`, izq + ancho - 60, yPie, { width: 60, align: 'right', lineBreak: false });
  }
  if (d.enlace && d.qr) {
    doc.switchToPage(paginas.start);
    doc.link(izq + ancho - anchoQr, arriba, anchoQr, anchoQr, d.enlace);
  }
  doc.end();
  return fin;
}
