import 'server-only';
import type { DestinoMapa } from '@/dominio/app-agente';
import type { EstadoLlave } from '@/dominio/medios';
import { fila, filas, type Ejecutor } from './tipos';

// Lecturas de la app del agente: dónde queda cada propiedad del día y cómo están sus llaves.

export interface LugarFila {
  id: number;
  codigo: string;
  destino: DestinoMapa;
  medios: number;
}

export async function lugares(ex: Ejecutor, codigos: string[]): Promise<LugarFila[]> {
  if (!codigos.length) return [];
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT p.id, p.codigo, CONCAT_WS(' ', p.calle, p.altura) AS direccion, u.ruta, p.coordenadas_confirmadas AS exacta,
            ST_Latitude(p.coordenadas) AS lat, ST_Longitude(p.coordenadas) AS lon,
            (SELECT COUNT(*) FROM propiedad_medios m WHERE m.propiedad_id = p.id) AS medios
       FROM propiedades p JOIN ubicaciones u ON u.id = p.ubicacion_id
      WHERE p.eliminado_en IS NULL AND p.codigo IN (${codigos.map(() => '?').join(',')})`,
    codigos,
  );
  return r.map((x) => ({
    id: Number(x.id),
    codigo: String(x.codigo),
    destino: { direccion: (x.direccion as string) || null, zona: String(x.ruta), punto: Number(x.exacta) === 1 ? { lat: Number(x.lat), lon: Number(x.lon) } : null },
    medios: Number(x.medios),
  }));
}

export interface LlaveFila {
  id: number;
  propiedadId: number;
  codigo: string;
  estado: EstadoLlave;
  quien: string | null;
  quienId: number | null;
  vencida: boolean;
}

export async function llavesDe(ex: Ejecutor, propiedades: number[]): Promise<LlaveFila[]> {
  if (!propiedades.length) return [];
  const r = await filas<Record<string, unknown>>(
    ex,
    `SELECT l.id, l.propiedad_id, l.codigo, l.estado, um.usuario_id, COALESCE(uq.nombre, um.tercero) AS quien,
            (l.estado = 'retirada' AND um.devolucion_prevista IS NOT NULL AND um.devolucion_prevista < UTC_TIMESTAMP(3)) AS vencida
       FROM llaves l
       LEFT JOIN llaves_movimientos um ON um.id = (SELECT MAX(x.id) FROM llaves_movimientos x WHERE x.llave_id = l.id)
       LEFT JOIN usuarios uq ON uq.id = um.usuario_id
      WHERE l.propiedad_id IN (${propiedades.map(() => '?').join(',')}) ORDER BY l.codigo`,
    propiedades,
  );
  return r.map((x) => ({
    id: Number(x.id),
    propiedadId: Number(x.propiedad_id),
    codigo: String(x.codigo),
    estado: x.estado as EstadoLlave,
    quien: x.estado === 'retirada' ? ((x.quien as string) ?? null) : null,
    quienId: x.estado === 'retirada' && x.usuario_id ? Number(x.usuario_id) : null,
    vencida: Number(x.vencida) === 1,
  }));
}

/** Tiene una visita activa (o de los últimos 7 días) a cargo en esa propiedad. */
export async function visitaAhi(ex: Ejecutor, usuarioId: number, propiedadId: number): Promise<boolean> {
  return !!(await fila(ex, "SELECT 1 FROM visitas WHERE propiedad_id = ? AND agente_id = ? AND estado <> 'cancelada' AND fin > CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY LIMIT 1", [propiedadId, usuarioId]));
}
