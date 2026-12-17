'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { NOMBRE_TIPO_DOCUMENTO, TIPOS_DOCUMENTO, type TipoDocumento } from '@/dominio/propietarios';
import { api } from '@/lib/api';

export interface DocumentoVista {
  id: number;
  tipo: TipoDocumento;
  nombre: string;
  tamano: number;
  creadoEn: string;
  deDueno: boolean;
  propio: boolean;
}

const peso = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`);
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });

/**
 * Documentos privados de la propiedad (escritura, expensas, impuestos…). Los comparten el dueño, desde
 * su cuenta del sitio, y el equipo, desde la ficha. No se publican nunca.
 */
export function DocumentosPropiedad(p: {
  /** Ruta de la API: la del portal del dueño o la del panel. */
  url: string;
  documentos: DocumentoVista[];
  puedeSubir: boolean;
  /** En el portal: el dueño solo borra lo que subió él. En el panel se borra cualquiera. */
  enPortal: boolean;
}) {
  const router = useRouter();
  const f = useEnvio();
  const [abierto, setAbierto] = useState(false);
  const [borrando, setBorrando] = useState<number | null>(null);

  const subir = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const datos = new FormData(form);
    const archivo = datos.get('archivo');
    void f.enviar(async () => {
      if (!(archivo instanceof File) || archivo.size === 0) throw new Error('Elegí el archivo que querés subir.');
      await api(p.url, { method: 'POST', body: datos, sinRenovar: p.enPortal });
      form.reset();
      setAbierto(false);
      router.refresh();
    });
  };

  const quitar = (id: number) => {
    setBorrando(id);
    void f.enviar(async () => {
      try {
        await api(`${p.url}/${id}`, { method: 'DELETE', sinRenovar: p.enPortal });
        router.refresh();
      } finally {
        setBorrando(null);
      }
    });
  };

  return (
    <section className="card stk" aria-labelledby="h-documentos" id="documentos">
      <div className="bar" style={{ margin: 0 }}>
        <h2 id="h-documentos">Documentos</h2>
        {p.puedeSubir && !abierto && (
          <button type="button" className="btn sm" onClick={() => (f.limpiar(), setAbierto(true))}>
            Subir documento
          </button>
        )}
      </div>
      <p className="note">{p.enPortal ? 'Solo los ve el equipo de la inmobiliaria. Nunca se publican.' : 'Documentación privada: no se publica. El propietario la ve en su cuenta del sitio.'}</p>

      {abierto && (
        <form onSubmit={subir} noValidate className="stk form-documento">
          <Campo etiqueta="Qué documento es" nombre="tipo" tipo="select" required opciones={TIPOS_DOCUMENTO.map((t) => ({ valor: t, texto: NOMBRE_TIPO_DOCUMENTO[t] }))} />
          <div className="fld">
            <label htmlFor="doc-archivo">Archivo</label>
            <input id="doc-archivo" name="archivo" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required />
            <span className="note">PDF o foto (JPG, PNG, WebP), hasta 15 MB.</span>
          </div>
          {f.error && <AvisoError>{f.error}</AvisoError>}
          <div className="acciones">
            <button type="button" className="btn" onClick={() => (f.limpiar(), setAbierto(false))}>
              Cancelar
            </button>
            <button type="submit" className="btn p" disabled={f.enviando}>
              {f.enviando ? 'Subiendo…' : 'Subir'}
            </button>
          </div>
        </form>
      )}
      {!abierto && f.error && <AvisoError>{f.error}</AvisoError>}

      {p.documentos.length === 0 ? (
        !abierto && <p className="note">{p.enPortal ? 'Todavía no hay documentos. Si tenés la escritura, el último pago de expensas o de impuestos, subilos acá y le ahorrás tiempo a tu agente.' : 'Sin documentos cargados.'}</p>
      ) : (
        <ul className="documentos">
          {p.documentos.map((d) => (
            <li key={d.id}>
              <div>
                <a href={`${p.url}/${d.id}`} target="_blank" rel="noopener">
                  {d.nombre}
                </a>
                <div className="note">
                  {NOMBRE_TIPO_DOCUMENTO[d.tipo]}, {peso(d.tamano)}, {fecha(d.creadoEn)}
                  {p.enPortal ? (d.propio ? '' : ', lo subió tu agente') : d.deDueno ? ', lo subió el propietario' : ''}
                </div>
              </div>
              {p.puedeSubir && (!p.enPortal || d.propio) && (
                <button type="button" className="btn sm" disabled={f.enviando} onClick={() => quitar(d.id)} aria-label={`Borrar ${d.nombre}`}>
                  {borrando === d.id ? 'Borrando…' : 'Borrar'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
