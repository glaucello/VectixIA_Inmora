'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CANALES, NOMBRE_CANAL, type Canal, type ConfiguracionCrm } from '@/dominio/crm';
import { NOMBRE_OPERACION, OPERACIONES, type Operacion } from '@/dominio/propiedades';
import { put } from '@/lib/api';
import { BuscadorUbicacion } from '../propiedades/BuscadorUbicacion';
import { AvisoError, useEnvio } from '../ui/Formulario';

type Regla = {
  clave: number;
  embudoId: number | null;
  canal: Canal | null;
  operacion: Operacion | null;
  tipoPropiedadId: number | null;
  ubicacionId: number | null;
  ubicacion: string | null;
  sucursalId: number | null;
  responsableId: number | null;
  activa: boolean;
};

let siguiente = 1;
const nueva = (): Regla => ({ clave: siguiente++, embudoId: null, canal: null, operacion: null, tipoPropiedadId: null, ubicacionId: null, ubicacion: null, sucursalId: null, responsableId: null, activa: true });
const num = (v: string) => (v ? Number(v) : null);

/** Reglas de asignación (la primera que coincide gana), captador primero y plazo de primera respuesta. */
export function EditorAsignacion({ c }: { c: ConfiguracionCrm }) {
  const router = useRouter();
  const f = useEnvio();
  const [reglas, setReglas] = useState<Regla[]>(() => c.reglas.map((r) => ({ ...r, clave: siguiente++ })));
  const [sla, setSla] = useState(String(c.slaMinutos));
  const [reasignar, setReasignar] = useState(c.slaReasignar);
  const [alCaptador, setAlCaptador] = useState(c.alCaptador);
  const [guardado, setGuardado] = useState(false);
  const [falta, setFalta] = useState<string | null>(null);
  const o = c.opciones;

  const cambiar = (clave: number, cambio: Partial<Regla>) => (setGuardado(false), setFalta(null), setReglas((l) => l.map((r) => (r.clave === clave ? { ...r, ...cambio } : r))));
  const mover = (i: number, d: -1 | 1) =>
    setReglas((l) => {
      const n = [...l];
      [n[i], n[i + d]] = [n[i + d]!, n[i]!];
      return n;
    });

  const guardar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setGuardado(false);
    const sinResp = reglas.findIndex((r) => !r.responsableId);
    setFalta(sinResp >= 0 ? `Regla ${sinResp + 1}: elegí quién recibe las consultas.` : null);
    if (sinResp >= 0) return;
    void f.enviar(async () => {
      await put('/api/v1/crm/configuracion', {
        reglas: reglas.map(({ clave: _c, ubicacion: _u, ...r }) => r),
        slaMinutos: Number(sla) || 0,
        slaReasignar: reasignar,
        alCaptador,
      });
      setGuardado(true);
      router.refresh();
    });
  };

  return (
    <form onSubmit={guardar} noValidate className="stk">
      <div className="bar">
        <div>
          <h1 className="pt">Asignación y plazos</h1>
          <p className="note">Quién recibe cada consulta nueva y en cuánto tiempo hay que responderla.</p>
        </div>
        <button type="submit" className="btn p" disabled={f.enviando}>
          {f.enviando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
      {(falta ?? f.error) && <AvisoError>{falta ?? f.error}</AvisoError>}
      {guardado && (
        <p className="aviso-ok" role="status">
          Cambios guardados. Se aplican a las próximas consultas.
        </p>
      )}

      <section className="card stk" aria-labelledby="t-orden">
        <h2 id="t-orden">Cómo se elige al responsable</h2>
        <ol className="pasos-asignacion">
          <li>
            <label className="chk">
              <input type="checkbox" checked={alCaptador} onChange={(e) => (setGuardado(false), setAlCaptador(e.target.checked))} />
              Si consultan por una propiedad, va a quien la captó (o a su responsable).
            </label>
          </li>
          <li>Si la persona ya tiene responsable, sigue con esa persona.</li>
          <li>Si no, la primera regla de la lista que coincide.</li>
          <li>Si ninguna coincide, en rotación entre el equipo de la sucursal.</li>
        </ol>
      </section>

      <section className="card stk" aria-labelledby="t-reglas">
        <div className="titulo-seccion">
          <h2 id="t-reglas">Reglas ({reglas.length})</h2>
          <button type="button" className="btn sm" onClick={() => (setGuardado(false), setReglas((l) => [...l, nueva()]))}>
            + Agregar regla
          </button>
        </div>
        {reglas.length === 0 && <p className="note">Sin reglas: las consultas que no van al captador se reparten en rotación.</p>}
        <ol className="reglas">
          {reglas.map((r, i) => (
            <li key={r.clave} className={r.activa ? undefined : 'inactiva'}>
              <fieldset>
                <legend>Regla {i + 1}</legend>
                <div className="reglas-campos">
                  <label className="sl">
                    Embudo
                    <select value={r.embudoId ?? ''} onChange={(e) => cambiar(r.clave, { embudoId: num(e.target.value) })}>
                      <option value="">Cualquiera</option>
                      {o.embudos.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sl">
                    Canal
                    <select value={r.canal ?? ''} onChange={(e) => cambiar(r.clave, { canal: (e.target.value || null) as Canal | null })}>
                      <option value="">Cualquiera</option>
                      {CANALES.map((x) => (
                        <option key={x} value={x}>
                          {NOMBRE_CANAL[x]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sl">
                    Operación
                    <select value={r.operacion ?? ''} onChange={(e) => cambiar(r.clave, { operacion: (e.target.value || null) as Operacion | null })}>
                      <option value="">Cualquiera</option>
                      {OPERACIONES.map((x) => (
                        <option key={x} value={x}>
                          {NOMBRE_OPERACION[x]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sl">
                    Tipo de propiedad
                    <select value={r.tipoPropiedadId ?? ''} onChange={(e) => cambiar(r.clave, { tipoPropiedadId: num(e.target.value) })}>
                      <option value="">Cualquiera</option>
                      {o.tipos.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  {o.sucursales.length > 1 && (
                    <label className="sl">
                      Sucursal
                      <select value={r.sucursalId ?? ''} onChange={(e) => cambiar(r.clave, { sucursalId: num(e.target.value) })}>
                        <option value="">Cualquiera</option>
                        {o.sucursales.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="sl">
                    Va a
                    <select value={r.responsableId ?? ''} required onChange={(e) => cambiar(r.clave, { responsableId: num(e.target.value) })}>
                      <option value="">Elegí a alguien…</option>
                      {o.equipo.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <BuscadorUbicacion
                  inicial={r.ubicacionId && r.ubicacion ? { id: r.ubicacionId, ruta: r.ubicacion } : null}
                  opcional
                  etiqueta="Zona (incluye los barrios de adentro; vacío: cualquiera)"
                  onCambio={(id, ruta) => cambiar(r.clave, { ubicacionId: id, ubicacion: ruta ?? null })}
                />
                <div className="acciones">
                  <label className="chk">
                    <input type="checkbox" checked={r.activa} onChange={(e) => cambiar(r.clave, { activa: e.target.checked })} />
                    Activa
                  </label>
                  <button type="button" className="btn sm" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir la regla ${i + 1}`}>
                    Subir
                  </button>
                  <button type="button" className="btn sm" disabled={i === reglas.length - 1} onClick={() => mover(i, 1)} aria-label={`Bajar la regla ${i + 1}`}>
                    Bajar
                  </button>
                  <button type="button" className="linkbtn" onClick={() => (setFalta(null), setReglas((l) => l.filter((x) => x.clave !== r.clave)))}>
                    Quitar
                  </button>
                </div>
              </fieldset>
            </li>
          ))}
        </ol>
      </section>

      <section className="card stk" aria-labelledby="t-sla">
        <h2 id="t-sla">Plazo de primera respuesta</h2>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="sl">
            Minutos para responder
            <input type="number" min={0} max={10080} inputMode="numeric" value={sla} onChange={(e) => (setGuardado(false), setSla(e.target.value))} style={{ width: 140 }} />
          </label>
          <p className="note" style={{ margin: 0 }}>
            0 = sin control. Al vencer, se crea una tarea y se avisa al responsable y a quienes supervisan.
          </p>
        </div>
        <label className="chk">
          <input type="checkbox" checked={reasignar} onChange={(e) => (setGuardado(false), setReasignar(e.target.checked))} />
          Si vence sin respuesta, pasarla a la siguiente persona de la rotación
        </label>
      </section>
    </form>
  );
}
