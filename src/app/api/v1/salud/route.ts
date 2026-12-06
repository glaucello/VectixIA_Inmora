import { NextResponse } from 'next/server';
import { pool } from '@/server/db';
import { versionEsquema } from '@/server/repos/salud';

export const dynamic = 'force-dynamic';

// Monitoreo externo cada 5 minutos (PLAN.md 7). Público, sin datos sensibles.
export async function GET() {
  const inicio = Date.now();
  try {
    const esquema = await versionEsquema(pool());
    return NextResponse.json(
      { estado: 'ok', base: 'ok', esquema, ms: Date.now() - inicio },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    console.error('[salud] la base no responde', e instanceof Error ? e.message : e);
    return NextResponse.json(
      { estado: 'degradado', base: 'error', ms: Date.now() - inicio },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
