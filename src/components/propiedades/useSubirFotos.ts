'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MAX_FOTO_BYTES, MAX_MEDIOS, type TipoMedio } from '@/dominio/medios';
import { mensajeError, subirArchivo } from '@/lib/api';

/** Sube fotos de a una (progreso real; una falla no frena el resto). La usan la ficha del panel y la app del agente. */
export function useSubirFotos(propiedadId: number, lugar: number) {
  const router = useRouter();
  const [progreso, setProgreso] = useState<{ hechas: number; total: number } | null>(null);
  const [errores, setErrores] = useState<string[]>([]);

  /** Devuelve cuántas se subieron. */
  async function subir(lista: File[], tipo: TipoMedio = 'foto'): Promise<number> {
    setErrores([]);
    if (lista.length > lugar) {
      setErrores([`Podés subir ${lugar} más (máximo ${MAX_MEDIOS} por propiedad). Elegí menos archivos.`]);
      return 0;
    }
    const fallas: string[] = [];
    setProgreso({ hechas: 0, total: lista.length });
    for (const [i, f] of lista.entries()) {
      if (f.size > MAX_FOTO_BYTES) fallas.push(`${f.name}: supera los 20 MB.`);
      else {
        try {
          const d = new FormData();
          d.set('archivo', f);
          d.set('tipo', tipo);
          await subirArchivo(`/api/v1/propiedades/${propiedadId}/medios`, d);
        } catch (e) {
          fallas.push(`${f.name}: ${mensajeError(e)}`);
        }
      }
      setProgreso({ hechas: i + 1, total: lista.length });
    }
    setProgreso(null);
    setErrores(fallas);
    router.refresh();
    return lista.length - fallas.length;
  }

  return { subir, progreso, errores, setErrores };
}
