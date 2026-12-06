import { NextResponse } from 'next/server';
import { VARIANTES_LOGO, type VarianteLogo } from '@/dominio/marca';
import { logoDelSitio } from '@/server/servicios/marca';

// Logo del manual aplicado, sin sesión: es la imagen pública de la marca (menú, login, portal).
// El sitio lo pide con ?v=<archivo>, así cada publicación trae la imagen nueva y se puede cachear.
export async function GET(_req: Request, ctx: { params: Promise<{ variante: string }> }) {
  const { variante } = await ctx.params;
  try {
    if (!(VARIANTES_LOGO as readonly string[]).includes(variante)) throw new Error('variante');
    const r = await logoDelSitio(variante as VarianteLogo);
    return new NextResponse(new Uint8Array(r.contenido), {
      headers: { 'Content-Type': r.mime, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch {
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
}
