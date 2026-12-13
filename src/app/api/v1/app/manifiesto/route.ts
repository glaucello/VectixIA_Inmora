import { NextResponse } from 'next/server';
import { manifiesto } from '@/server/servicios/app-instalable';
import { temaDelSitio } from '@/server/servicios/tema';

export const dynamic = 'force-dynamic';

// Manifiesto de la app instalable, sin sesión (el navegador lo pide sin cookies). Solo tiene datos públicos de la marca.
export async function GET() {
  return NextResponse.json(manifiesto(await temaDelSitio()), { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
