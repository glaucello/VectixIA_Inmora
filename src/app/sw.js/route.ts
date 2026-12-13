import { NextResponse } from 'next/server';
import { codigoServiceWorker } from '@/server/servicios/app-instalable';
import { temaDelSitio } from '@/server/servicios/tema';

export const dynamic = 'force-dynamic';

// Service worker de la app del agente. Va en la raíz para alcanzar todo el sitio; nunca se cachea.
export async function GET() {
  return new NextResponse(codigoServiceWorker(await temaDelSitio()), {
    headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache, no-store, must-revalidate' },
  });
}
