import { z } from 'zod';
import { TIPOS_DOCUMENTO } from '@/dominio/propietarios';

export const TipoDoc = z.enum(TIPOS_DOCUMENTO, { error: 'Elegí qué documento es.' });
