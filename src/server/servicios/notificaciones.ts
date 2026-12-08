import 'server-only';
import { pool } from '../db';
import * as repo from '../repos/notificaciones';
import type { Usuario } from './sesion';

// Campana del backoffice: avisos de consultas nuevas, SLA vencidos, tareas asignadas y llaves.
// Cada uno ve y marca solo los suyos.

export const ultimas = (u: Usuario) => repo.deUsuario(pool(), u.id);
export const marcarLeidas = (u: Usuario, ids: number[] | null) => repo.marcarLeidas(pool(), u.id, ids);
