'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { LARGO_TEXTO_ALTERNATIVO, MAX_FOTO_BYTES, MAX_MEDIOS, urlMedio, type Medio, type TipoMedio } from '@/dominio/medios';
import { borrar, mensajeError, patch, put, subirArchivo } from '@/lib/api';

interface Props {
  propiedadId: number;
  medios: Medio[];
  puedeEditar: boolean;
  /** Texto alternativo por defecto (el título de la propiedad). */
  titulo: string;
}

/** Fotos y planos de la ficha: subir varias a la vez, portada, orden, texto alternativo y borrar. */
export function FotosPropiedad({ propiedadId, medios, puedeEditar, titulo }: Props) {
  const router = useRouter();
  const archivos = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<TipoMedio>('foto');
  const [progreso, setProgreso] = useState<{ hechas: number; total: number } | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState<Medio | null>(null);
  const [borrando, setBorrando] = useState<Medio | null>(null);
  const accion = useEnvio();
  const base = `/api/v1/propiedades/${propiedadId}/medios`;
  const fotos = medios.filter((m) => m.tipo === 'foto');
  const planos = medios.filter((m) => m.tipo === 'plano');
  const lugar = MAX_MEDIOS - medios.length;

  async function subir(lista: File[]) {
    setErrores([]);
    if (lista.length > lugar) {
      setErrores([`Podés subir ${lugar} más (máximo ${MAX_MEDIOS} por propiedad). Elegí menos archivos.`]);
      return;
    }
    const fallas: string[] = [];
    setProgreso({ hechas: 0, total: lista.length });
    // De a una: cada foto se procesa en el servidor; así el progreso es real y una falla no frena el resto.
    for (const [i, f] of lista.entries()) {
      if (f.size > MAX_FOTO_BYTES) fallas.push(`${f.name}: supera los 20 MB.`);
      else {
        try {
          const d = new FormData();
          d.set('archivo', f);
          d.set('tipo', tipo);
          await subirArchivo(base, d);
        } catch (e) {
          fallas.push(`${f.name}: ${mensajeError(e)}`);
        }
      }
      setProgreso({ hechas: i + 1, total: lista.length });
    }
    setProgreso(null);
    setErrores(fallas);
    if (archivos.current) archivos.current.value = '';
    router.refresh();
  }

  async function correr(fn: () => Promise<unknown>) {
    setOcupado(true);
    setErrores([]);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setErrores([mensajeError(e)]);
    } finally {
      setOcupado(false);
    }
  }

  /** Mueve un medio dentro de su grupo (fotos o planos) y manda el orden completo. */
  const mover = (m: Medio, paso: -1 | 1) =>
    correr(async () => {
      const grupo = [...(m.tipo === 'foto' ? fotos : planos)];
      const i = grupo.findIndex((x) => x.id === m.id);
      const j = i + paso;
      if (j < 0 || j >= grupo.length) return;
      [grupo[i], grupo[j]] = [grupo[j]!, grupo[i]!];
      const ids = m.tipo === 'foto' ? [...grupo, ...planos] : [...fotos, ...grupo];
      await put(`${base}/orden`, { ids: ids.map((x) => x.id) });
    });

  const grilla = (lista: Medio[], nombre: string) =>
    lista.length > 0 && (
      <>
        <h3 className="note">{nombre}</h3>
        <ul className="fotos" aria-label={nombre}>
          {lista.map((m, i) => {
            const alt = m.textoAlternativo ?? `${titulo} (${m.tipo === 'foto' ? 'foto' : 'plano'} ${i + 1})`;
            return (
              <li key={m.id} className={m.portada ? 'foto portada' : 'foto'}>
                <a href={urlMedio(m.id, 'grande')} target="_blank" rel="noopener" title="Ver en grande">
                  {/* Imágenes propias ya optimizadas (WebP a medida): no hace falta next/image. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urlMedio(m.id, 'chica')} alt={alt} width={m.ancho && m.alto ? 480 : undefined} height={m.ancho && m.alto ? Math.round((480 * m.alto) / m.ancho) : undefined} loading="lazy" />
                </a>
                {m.portada && <span className="chip-portada">Portada</span>}
                {!m.textoAlternativo && puedeEditar && <span className="sr-only">Sin descripción propia</span>}
                {puedeEditar && (
                  <div className="foto-acciones" role="group" aria-label={`Acciones de ${alt}`}>
                    <button type="button" className="btn sm" onClick={() => mover(m, -1)} disabled={ocupado || i === 0} aria-label="Mover antes">
                      ←
                    </button>
                    <button type="button" className="btn sm" onClick={() => mover(m, 1)} disabled={ocupado || i === lista.length - 1} aria-label="Mover después">
                      →
                    </button>
                    {m.tipo === 'foto' && !m.portada && (
                      <button type="button" className="btn sm" onClick={() => correr(() => patch(`${base}/${m.id}`, { portada: true }))} disabled={ocupado}>
                        Portada
                      </button>
                    )}
                    <button type="button" className="btn sm" onClick={() => (accion.limpiar(), setEditando(m))} disabled={ocupado}>
                      Describir
                    </button>
                    <button type="button" className="btn sm" onClick={() => (accion.limpiar(), setBorrando(m))} disabled={ocupado} aria-label="Borrar">
                      Borrar
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </>
    );

  return (
    <section className="card stk" aria-labelledby="h-fotos" id="fotos">
      <div className="bar" style={{ margin: 0 }}>
        <div>
          <h2 id="h-fotos">Fotos y planos</h2>
          <p className="note">
            {medios.length === 0 ? 'Todavía no hay fotos.' : `${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}${planos.length ? ` y ${planos.length} ${planos.length === 1 ? 'plano' : 'planos'}` : ''}.`}{' '}
            Se les borra la ubicación GPS y los datos de la cámara; la marca de agua se aplica según la identidad de marca.
          </p>
        </div>
      </div>

      {puedeEditar && lugar > 0 && (
        <form className="row" style={{ alignItems: 'flex-end' }} onSubmit={(e) => e.preventDefault()}>
          <label className="sl">
            Tipo
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoMedio)} disabled={progreso !== null}>
              <option value="foto">Fotos</option>
              <option value="plano">Planos</option>
            </select>
          </label>
          <label className="sl" style={{ flex: '1 1 260px' }}>
            Elegir imágenes (JPG, PNG o WebP, hasta 20 MB cada una)
            <input
              ref={archivos}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={progreso !== null}
              onChange={(e) => {
                const lista = [...(e.target.files ?? [])];
                if (lista.length) void subir(lista);
              }}
            />
          </label>
        </form>
      )}
      {progreso && (
        <div role="status" className="stk" style={{ gap: 6 }}>
          <span className="note">
            Procesando {progreso.hechas} de {progreso.total}…
          </span>
          <progress max={progreso.total} value={progreso.hechas} aria-label="Progreso de la subida" />
        </div>
      )}
      {errores.length > 0 && (
        <AvisoError>
          {errores.length === 1 ? (
            errores[0]
          ) : (
            <ul className="lista-fila">
              {errores.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </AvisoError>
      )}

      {grilla(fotos, 'Fotos')}
      {grilla(planos, 'Planos')}

      <Dialogo abierto={editando !== null} titulo="Describir la imagen" onCerrar={() => setEditando(null)}>
        {editando && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const texto = String(new FormData(e.currentTarget).get('texto') ?? '').trim() || null;
              void accion.enviar(async () => {
                await patch(`${base}/${editando.id}`, { textoAlternativo: texto });
                setEditando(null);
                router.refresh();
              });
            }}
          >
            <Campo
              tipo="texto"
              etiqueta="Qué se ve en la imagen"
              nombre="texto"
              defaultValue={editando.textoAlternativo ?? ''}
              maxLength={LARGO_TEXTO_ALTERNATIVO}
              ayuda="Lo leen quienes usan lector de pantalla y los buscadores. Ej.: “Living comedor con balcón a la calle”."
              error={accion.campos.textoAlternativo}
            />
            {accion.error && <AvisoError>{accion.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setEditando(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={accion.enviando}>
                {accion.enviando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>

      <Dialogo abierto={borrando !== null} titulo="¿Borrar esta imagen?" onCerrar={() => setBorrando(null)}>
        {borrando && (
          <div className="cuerpo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urlMedio(borrando.id, 'chica')} alt="" style={{ maxWidth: '100%', borderRadius: 8 }} />
            <p className="note">Se borra de la ficha y del portal, y no se puede recuperar.{borrando.portada ? ' La siguiente foto pasa a ser la portada.' : ''}</p>
            {accion.error && <AvisoError>{accion.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setBorrando(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn dk"
                disabled={accion.enviando}
                onClick={() =>
                  accion.enviar(async () => {
                    await borrar(`${base}/${borrando.id}`);
                    setBorrando(null);
                    router.refresh();
                  })
                }
              >
                {accion.enviando ? 'Borrando…' : 'Borrar imagen'}
              </button>
            </div>
          </div>
        )}
      </Dialogo>
    </section>
  );
}
