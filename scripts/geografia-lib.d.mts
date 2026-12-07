import type { Connection } from 'mysql2/promise';
export function slug(texto: string): string;
export function cargarGeografia(cx: Connection, o?: { archivo?: string; log?: (m: string) => void }): Promise<number>;
