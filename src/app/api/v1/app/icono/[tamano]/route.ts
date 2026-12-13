import { NextResponse } from 'next/server';
import { ICONOS_APP, iconoApp, type IconoApp } from '@/server/servicios/app-instalable';
import { temaDelSitio } from '@/server/servicios/tema';

// Ícono de la app con el isotipo de la marca aplicada, sin sesión. Se pide con ?v=<versión>: cada publicación trae el nuevo.
export async function GET(_req: Request, ctx: { params: Promise<{ tamano: string }> }) {
  const { tamano } = await ctx.params;
  if (!Object.hasOwn(ICONOS_APP, tamano)) return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new NextResponse(new Uint8Array(await iconoApp(await temaDelSitio(), tamano as IconoApp)), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' },
  });
}
