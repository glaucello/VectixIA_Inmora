'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { IconoCampana } from '@/components/Iconos';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, useEnvio } from '@/components/ui/Formulario';
import { FRECUENCIAS, NOMBRE_FRECUENCIA, type Frecuencia } from '@/dominio/cuenta-buscador';
import { api } from '@/lib/api';
import { urlIngresar, useFavoritos } from './favoritos-cliente';

/**
 * "Crear alerta": guarda los filtros de la búsqueda y avisa por correo cuando se publica algo que
 * los cumple. Sin cuenta lleva a "Ingresar" y vuelve a la misma búsqueda.
 */
export function CrearAlerta({ consulta, descripcion, destacado = false }: { consulta: string; descripcion: string; destacado?: boolean }) {
  const router = useRouter();
  const { cargado, sesion } = useFavoritos();
  const [abierto, setAbierto] = useState(false);
  const [creada, setCreada] = useState(false);
  const { enviando, error, enviar, limpiar } = useEnvio();

  const abrir = () => {
    if (!sesion) {
      router.push(urlIngresar());
      return;
    }
    limpiar();
    setCreada(false);
    setAbierto(true);
  };

  const guardar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    void enviar(async () => {
      await api('/api/v1/portal/alertas', {
        method: 'POST',
        sinRenovar: true,
        body: JSON.stringify({ consulta, nombre: String(d.get('nombre') ?? '').trim() || null, frecuencia: String(d.get('frecuencia')) as Frecuencia }),
      });
      setCreada(true);
    });
  };

  return (
    <>
      <button type="button" className={`btn${destacado ? ' p' : ' sm'} crear-alerta`} onClick={abrir} disabled={!cargado}>
        <IconoCampana tam={18} />
        {destacado ? 'Avisame cuando haya' : 'Crear alerta'}
      </button>
      <Dialogo abierto={abierto} titulo={creada ? 'Listo, alerta creada' : 'Avisame por correo'} onCerrar={() => setAbierto(false)}>
        {creada ? (
          <div className="cuerpo">
            <p>Te vamos a escribir cuando se publique algo nuevo para esta búsqueda. Las alertas las cambiás o pausás desde tu cuenta.</p>
            <div className="acciones">
              <Link href="/mi-cuenta#alertas" className="btn">
                Ver mis alertas
              </Link>
              <button type="button" className="btn p" onClick={() => setAbierto(false)}>
                Seguir buscando
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={guardar}>
            <p className="note">{descripcion}</p>
            <div className="fld">
              <label htmlFor="alerta-nombre">Nombre de la alerta</label>
              <input id="alerta-nombre" name="nombre" maxLength={80} defaultValue={descripcion.slice(0, 80)} />
            </div>
            <fieldset className="fld">
              <legend>¿Cada cuánto te escribimos?</legend>
              {FRECUENCIAS.map((f) => (
                <label key={f} className="check">
                  <input type="radio" name="frecuencia" value={f} defaultChecked={f === 'diaria'} />
                  {NOMBRE_FRECUENCIA[f]}
                </label>
              ))}
            </fieldset>
            <p className="note">Solo te avisamos lo que se publique de ahora en adelante.</p>
            {error && <AvisoError>{error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setAbierto(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={enviando}>
                {enviando ? 'Creando…' : 'Crear alerta'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>
    </>
  );
}
