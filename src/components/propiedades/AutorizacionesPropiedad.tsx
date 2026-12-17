'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip, type TipoEstado } from '@/components/EstadoChip';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { diaSiguiente, diasEntre, fechaCorta, MAX_PDF_AUTORIZACION, NOMBRE_ESTADO_AUTORIZACION, type Autorizacion } from '@/dominio/autorizaciones';
import { MONEDAS, NOMBRE_OPERACION, OPERACIONES, type Operacion } from '@/dominio/propiedades';
import { post, subirArchivo } from '@/lib/api';

type Dialogo = { tipo: 'alta' } | { tipo: 'corregir' | 'renovar' | 'revocar'; a: Autorizacion } | null;

const sumarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const numero = (d: FormData, k: string) => {
  const s = String(d.get(k) ?? '').trim().replace(/\./g, '').replace(',', '.');
  return s ? Number(s) : null;
};
const decimal = (d: FormData, k: string) => {
  const s = String(d.get(k) ?? '').trim().replace(',', '.');
  return s ? Number(s) : null;
};
const honorariosDe = (d: FormData) => ({ honorariosPct: decimal(d, 'honorariosPct'), honorariosMonto: numero(d, 'honorariosMonto'), honorariosMoneda: String(d.get('honorariosMoneda') ?? '') || null });
const sinCero = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

function chip(a: Autorizacion, hoy: string): { tipo: TipoEstado; texto: string } {
  if (a.estado !== 'vigente') return { tipo: a.estado === 'vencida' ? 'atencion' : a.estado === 'revocada' ? 'negativo' : 'pendiente', texto: NOMBRE_ESTADO_AUTORIZACION[a.estado] };
  if (a.desde > hoy) return { tipo: 'pendiente', texto: `Desde el ${fechaCorta(a.desde)}` };
  const dias = diasEntre(hoy, a.hasta);
  if (dias <= 30) return { tipo: 'atencion', texto: dias === 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `Vence en ${dias} días` };
  return { tipo: 'positivo', texto: 'Vigente' };
}

function honorariosTexto(a: Autorizacion) {
  const partes = [a.honorariosPct !== null ? `${a.honorariosPct.toLocaleString('es-AR')} %` : null, a.honorariosMonto !== null ? `${a.honorariosMoneda ?? ''} ${a.honorariosMonto.toLocaleString('es-AR')}`.trim() : null].filter(Boolean);
  return partes.length ? `Honorarios: ${partes.join(' + ')}` : null;
}

function CamposHonorarios({ a, f }: { a?: Autorizacion; f: ReturnType<typeof useEnvio> }) {
  return (
    <div className="f2">
      <Campo etiqueta="Honorarios (%)" nombre="honorariosPct" inputMode="decimal" maxLength={6} defaultValue={sinCero(a?.honorariosPct ?? null)} error={f.campos.honorariosPct} ayuda="Pactados con el propietario." />
      <div className="f2">
        <Campo etiqueta="Monto fijo" nombre="honorariosMonto" inputMode="decimal" maxLength={16} defaultValue={sinCero(a?.honorariosMonto ?? null)} error={f.campos.honorariosMonto} />
        <Campo tipo="select" etiqueta="Moneda" nombre="honorariosMoneda" defaultValue={a?.honorariosMoneda ?? 'USD'} opciones={MONEDAS.map((m) => ({ valor: m, texto: m }))} error={f.campos.honorariosMoneda} />
      </div>
    </div>
  );
}

/** Autorizaciones firmadas por el propietario: vigencia, exclusividad, honorarios y el PDF. */
export function AutorizacionesPropiedad(p: { propiedadId: number; autorizaciones: Autorizacion[]; puedeEditar: boolean; puedeDocumentos: boolean; hoy: string; operaciones: Operacion[] }) {
  const router = useRouter();
  const f = useEnvio();
  const pdf = useEnvio();
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const url = `/api/v1/propiedades/${p.propiedadId}/autorizaciones`;
  const abrir = (d: Dialogo) => (f.limpiar(), pdf.limpiar(), setDialogo(d));
  const listo = () => (setDialogo(null), router.refresh());
  const operacionInicial = p.operaciones[0] ?? 'venta';

  const guardar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!dialogo) return;
    const d = new FormData(ev.currentTarget);
    void f.enviar(async () => {
      if (dialogo.tipo === 'renovar') {
        await post(`${url}/${dialogo.a.id}`, { accion: 'renovar', datos: { hasta: String(d.get('hasta') ?? ''), ...honorariosDe(d) } });
      } else {
        const datos = { operacion: String(d.get('operacion')), exclusiva: d.get('exclusiva') === 'on', desde: String(d.get('desde') ?? ''), hasta: String(d.get('hasta') ?? ''), ...honorariosDe(d) };
        if (dialogo.tipo === 'alta') await post(url, datos);
        else await post(`${url}/${dialogo.a.id}`, { accion: 'corregir', datos });
      }
      listo();
    });
  };

  const subir = (a: Autorizacion, archivo: File | undefined) => {
    if (!archivo) return;
    void pdf.enviar(async () => {
      if (archivo.size > MAX_PDF_AUTORIZACION) throw new Error('El PDF supera los 10 MB. Escanealo con menos resolución.');
      const datos = new FormData();
      datos.append('archivo', archivo);
      await subirArchivo(`${url}/${a.id}/pdf`, datos);
      router.refresh();
    });
  };

  const edicion = dialogo && (dialogo.tipo === 'alta' || dialogo.tipo === 'corregir') ? dialogo : null;
  const base = edicion?.tipo === 'corregir' ? edicion.a : undefined;

  return (
    <section className="card stk" aria-labelledby="h-autorizaciones" id="autorizaciones">
      <div className="bar" style={{ margin: 0 }}>
        <h2 id="h-autorizaciones">Autorizaciones</h2>
        {p.puedeEditar && (
          <button type="button" className="btn sm" onClick={() => abrir({ tipo: 'alta' })}>
            + Autorización
          </button>
        )}
      </div>
      {p.autorizaciones.length === 0 && <p className="note">Sin autorizaciones cargadas. Cargá la firmada por el propietario y te avisamos antes de que venza.</p>}
      {pdf.error && <AvisoError>{pdf.error}</AvisoError>}
      <ul className="titulares">
        {p.autorizaciones.map((a) => {
          const c = chip(a, p.hoy);
          const activa = a.estado === 'vigente' || a.estado === 'vencida';
          return (
            <li key={a.id}>
              <div className="llave-cab">
                <b>
                  {NOMBRE_OPERACION[a.operacion]} · {a.exclusiva ? 'Exclusiva' : 'No exclusiva'}
                </b>
                <EstadoChip tipo={c.tipo}>{c.texto}</EstadoChip>
              </div>
              <div className="note">
                Del {fechaCorta(a.desde)} al {fechaCorta(a.hasta)}
                {a.conArchivo ? ' · PDF firmado cargado' : ' · Sin PDF firmado'}
                {honorariosTexto(a) && <> · {honorariosTexto(a)}</>}
              </div>
              <div className="acciones">
                {a.conArchivo && p.puedeDocumentos && (
                  <a className="btn sm" href={`${url}/${a.id}/pdf`} target="_blank" rel="noopener">
                    Ver PDF
                  </a>
                )}
                {p.puedeEditar && p.puedeDocumentos && activa && (
                  <label className="btn sm">
                    {pdf.enviando ? 'Subiendo…' : a.conArchivo ? 'Reemplazar PDF' : 'Subir PDF firmado'}
                    <input type="file" accept="application/pdf" className="sr-only" disabled={pdf.enviando} onChange={(e) => (subir(a, e.target.files?.[0]), (e.target.value = ''))} />
                  </label>
                )}
                {p.puedeEditar && activa && (
                  <button type="button" className="btn sm" onClick={() => abrir({ tipo: 'renovar', a })}>
                    Renovar
                  </button>
                )}
                {p.puedeEditar && a.estado === 'vigente' && (
                  <>
                    <button type="button" className="btn sm" onClick={() => abrir({ tipo: 'corregir', a })}>
                      Corregir
                    </button>
                    <button type="button" className="btn sm" onClick={() => abrir({ tipo: 'revocar', a })}>
                      Revocar
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <Dialogo abierto={edicion !== null} titulo={edicion?.tipo === 'corregir' ? 'Corregir autorización' : 'Nueva autorización'} onCerrar={() => setDialogo(null)}>
        {edicion && (
          <form onSubmit={guardar} noValidate className="stk">
            <div className="f2">
              <Campo tipo="select" etiqueta="Operación" nombre="operacion" defaultValue={base?.operacion ?? operacionInicial} opciones={OPERACIONES.map((o) => ({ valor: o, texto: NOMBRE_OPERACION[o] }))} error={f.campos.operacion} />
              <label className="chk" style={{ alignSelf: 'end' }}>
                <input type="checkbox" name="exclusiva" defaultChecked={base?.exclusiva ?? false} /> Exclusiva
              </label>
            </div>
            <div className="f2">
              <Campo etiqueta="Desde" nombre="desde" tipo="date" required defaultValue={base?.desde ?? p.hoy} error={f.campos.desde} />
              <Campo etiqueta="Vence el" nombre="hasta" tipo="date" required defaultValue={base?.hasta ?? sumarDias(p.hoy, 180)} error={f.campos.hasta} />
            </div>
            <CamposHonorarios a={base} f={f} />
            {edicion.tipo === 'alta' && <p className="note">El PDF firmado se sube después, desde la lista.</p>}
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setDialogo(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>

      <Dialogo abierto={dialogo?.tipo === 'renovar'} titulo="Renovar autorización" onCerrar={() => setDialogo(null)}>
        {dialogo?.tipo === 'renovar' && (
          <form onSubmit={guardar} noValidate className="stk">
            <p className="note">
              Se crea una autorización nueva de {NOMBRE_OPERACION[dialogo.a.operacion].toLowerCase()} desde el{' '}
              {fechaCorta(dialogo.a.estado === 'vigente' ? diaSiguiente(dialogo.a.hasta) : p.hoy)}. La actual queda como renovada. Después subí el PDF firmado de la renovación.
            </p>
            <Campo etiqueta="Nuevo vencimiento" nombre="hasta" tipo="date" required autoFocus defaultValue={sumarDias(dialogo.a.estado === 'vigente' ? dialogo.a.hasta : p.hoy, 180)} error={f.campos.hasta} />
            <CamposHonorarios a={dialogo.a} f={f} />
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setDialogo(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Renovando…' : 'Renovar'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>

      <Dialogo abierto={dialogo?.tipo === 'revocar'} titulo="Revocar autorización" onCerrar={() => setDialogo(null)}>
        {dialogo?.tipo === 'revocar' && (
          <div className="cuerpo">
            <p>
              La autorización de {NOMBRE_OPERACION[dialogo.a.operacion].toLowerCase()} deja de estar vigente desde hoy y no se avisa más su vencimiento. Usalo si el propietario
              la dejó sin efecto.
            </p>
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={() => setDialogo(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn p"
                disabled={f.enviando}
                onClick={() =>
                  void f.enviar(async () => {
                    await post(`${url}/${dialogo.a.id}`, { accion: 'revocar' });
                    listo();
                  })
                }
              >
                {f.enviando ? 'Revocando…' : 'Revocar'}
              </button>
            </div>
          </div>
        )}
      </Dialogo>
    </section>
  );
}
