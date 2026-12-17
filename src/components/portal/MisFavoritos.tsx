'use client';
/* eslint-disable @next/next/no-img-element -- fotos propias ya optimizadas (WebP a medida) */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MAX_COMPARAR, type Favorito } from '@/dominio/cuenta-buscador';
import { urlMedio } from '@/dominio/medios';
import { NOMBRE_OPERACION, precioTexto } from '@/dominio/propiedades';
import { api, mensajeError } from '@/lib/api';

/** Propiedades guardadas: nota privada, quitar y elegir hasta 4 para comparar. */
export function MisFavoritos({ favoritos }: { favoritos: Favorito[] }) {
  const router = useRouter();
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!favoritos.length) {
    return (
      <div className="vacio-cuenta">
        <p>Todavía no guardaste propiedades. Tocá el corazón en las que te gusten y las vas a encontrar acá.</p>
        <Link href="/buscar" className="btn p">
          Buscar propiedades
        </Link>
      </div>
    );
  }

  const alternar = (codigo: string) => setElegidas((e) => (e.includes(codigo) ? e.filter((x) => x !== codigo) : [...e, codigo]));
  const quitar = async (f: Favorito) => {
    setError(null);
    try {
      await api(`/api/v1/portal/favoritos/${f.propiedadId}`, { method: 'DELETE', sinRenovar: true });
      setElegidas((e) => e.filter((x) => x !== f.codigo));
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  return (
    <>
      <div className="barra-comparar" aria-live="polite">
        <span className="note">
          {elegidas.length === 0
            ? `Elegí entre 2 y ${MAX_COMPARAR} para compararlas lado a lado.`
            : `${elegidas.length} elegida${elegidas.length === 1 ? '' : 's'} para comparar${elegidas.length === 1 ? ': elegí al menos otra.' : '.'}`}
        </span>
        {elegidas.length >= 2 && (
          <Link className="btn p sm" href={`/comparar?p=${elegidas.join(',')}`}>
            Comparar {elegidas.length}
          </Link>
        )}
      </div>
      {error && (
        <p role="alert" className="aviso-error">
          {error}
        </p>
      )}
      <ul className="lista-favoritos">
        {favoritos.map((f) => (
          <ItemFavorito
            key={f.propiedadId}
            f={f}
            elegida={elegidas.includes(f.codigo)}
            bloqueada={!elegidas.includes(f.codigo) && elegidas.length >= MAX_COMPARAR}
            onElegir={() => alternar(f.codigo)}
            onQuitar={() => void quitar(f)}
          />
        ))}
      </ul>
    </>
  );
}

function ItemFavorito({ f, elegida, bloqueada, onElegir, onQuitar }: { f: Favorito; elegida: boolean; bloqueada: boolean; onElegir: () => void; onQuitar: () => void }) {
  const [nota, setNota] = useState(f.nota ?? '');
  const [guardada, setGuardada] = useState(f.nota ?? '');
  const [estado, setEstado] = useState<'quieta' | 'guardando' | 'guardada' | 'error'>('quieta');
  const t = f.tarjeta;
  const op = t?.operaciones[0];
  const cambiada = nota.trim() !== guardada;

  const guardarNota = async () => {
    setEstado('guardando');
    try {
      await api(`/api/v1/portal/favoritos/${f.propiedadId}`, { method: 'PUT', sinRenovar: true, body: JSON.stringify({ nota: nota.trim() || null }) });
      setGuardada(nota.trim());
      setEstado('guardada');
    } catch {
      setEstado('error');
    }
  };

  return (
    <li className={t ? undefined : 'no-disponible'}>
      <div className="fav-foto">
        {t?.foto ? <img src={urlMedio(t.foto.id, 'chica', true)} alt="" width={160} height={120} loading="lazy" /> : <span className="sin-foto">{t ? 'Sin fotos' : 'No disponible'}</span>}
      </div>
      <div className="fav-info">
        {t ? (
          <>
            <div className="precio">{op ? precioTexto(op) : 'Consultar'}</div>
            <h3>
              <Link href={`/propiedad/${t.slug}`}>{f.titulo}</Link>
            </h3>
            <div className="note">
              {t.ubicacion}
              {op && ` · ${t.operaciones.map((o) => NOMBRE_OPERACION[o.operacion]).join(' y ')}`}
            </div>
          </>
        ) : (
          <>
            <h3>{f.titulo}</h3>
            <div className="note">Ya no está publicada. Puede que se haya vendido o alquilado.</div>
          </>
        )}
        <div className="fld nota-fav">
          <label htmlFor={`nota-${f.propiedadId}`}>Tu nota (solo la ves vos)</label>
          <textarea
            id={`nota-${f.propiedadId}`}
            rows={2}
            maxLength={500}
            value={nota}
            placeholder="Ej.: me gustó el balcón, preguntar por la cochera"
            onChange={(e) => {
              setNota(e.target.value);
              setEstado('quieta');
            }}
          />
          <div className="row">
            {cambiada && (
              <button type="button" className="btn sm" onClick={() => void guardarNota()} disabled={estado === 'guardando'}>
                {estado === 'guardando' ? 'Guardando…' : 'Guardar nota'}
              </button>
            )}
            <span role="status" className="note">
              {estado === 'guardada' ? 'Nota guardada.' : estado === 'error' ? 'No pudimos guardar la nota. Probá de nuevo.' : ''}
            </span>
          </div>
        </div>
      </div>
      <div className="fav-acciones">
        {t && (
          <label className="check">
            <input type="checkbox" checked={elegida} disabled={bloqueada} onChange={onElegir} />
            Comparar
          </label>
        )}
        <button type="button" className="btn sm" onClick={onQuitar}>
          Quitar
        </button>
      </div>
    </li>
  );
}
