'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  NOMBRE_OPERACION_OPORTUNIDAD,
  NOMBRE_PRIORIDAD,
  NOMBRE_TIPO_INTERACCION,
  OPERACIONES_DE,
  operacionPropiedad,
  PRIORIDADES,
  TIPOS_INTERACCION_MANUAL,
  type Oportunidad,
} from '@/dominio/crm';
import { MONEDAS, NOMBRE_OPERACION, OPERACIONES } from '@/dominio/propiedades';
import { patch, post, put } from '@/lib/api';
import { BuscadorUbicacion } from '../propiedades/BuscadorUbicacion';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';
import { aIso, aLocal } from './comun';

type OpcionOp = { id: number; texto: string };
const opcionesOp = (ops: OpcionOp[], ninguna: string | null) => [...(ninguna !== null ? [{ valor: '', texto: ninguna }] : []), ...ops.map((o) => ({ valor: String(o.id), texto: o.texto }))];

/** "Registrar interacción": llamada, WhatsApp, correo, reunión o nota. Un contacto saliente cumple el SLA. */
export function DialogoInteraccion({
  abierto,
  onCerrar,
  personaId,
  oportunidades,
  sinOportunidad,
  oportunidadInicial,
}: {
  abierto: boolean;
  onCerrar: () => void;
  personaId: number;
  /** Oportunidades abiertas que la persona puede editar. */
  oportunidades: OpcionOp[];
  /** Puede registrar sin oportunidad (tiene permiso para editar a la persona). */
  sinOportunidad: boolean;
  oportunidadInicial?: number | null;
}) {
  const router = useRouter();
  const f = useEnvio();
  const [tipo, setTipo] = useState<(typeof TIPOS_INTERACCION_MANUAL)[number]>('llamada');
  const cerrar = () => (f.limpiar(), setTipo('llamada'), onCerrar());

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const op = String(d.get('oportunidadId') ?? '');
    void f.enviar(async () => {
      await post(`/api/v1/personas/${personaId}/interacciones`, {
        tipo,
        direccion: tipo === 'nota' ? 'interna' : String(d.get('direccion') ?? 'saliente'),
        resumen: String(d.get('resumen') ?? ''),
        oportunidadId: op ? Number(op) : null,
        ocurrioEn: aIso(String(d.get('ocurrioEn') ?? '')),
      });
      cerrar();
      router.refresh();
    });
  };

  const inicial = oportunidadInicial ?? (sinOportunidad ? null : (oportunidades[0]?.id ?? null));
  return (
    <Dialogo abierto={abierto} titulo="Registrar interacción" onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="f2">
          <Campo
            etiqueta="Qué fue"
            nombre="tipo"
            tipo="select"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as typeof tipo)}
            opciones={TIPOS_INTERACCION_MANUAL.map((t) => ({ valor: t, texto: NOMBRE_TIPO_INTERACCION[t] }))}
          />
          {tipo !== 'nota' && (
            <Campo
              etiqueta="Quién inició"
              nombre="direccion"
              tipo="select"
              defaultValue="saliente"
              opciones={[
                { valor: 'saliente', texto: 'Nosotros' },
                { valor: 'entrante', texto: 'La persona' },
              ]}
            />
          )}
        </div>
        {(oportunidades.length > 0 || !sinOportunidad) && (
          <Campo
            etiqueta="Oportunidad"
            nombre="oportunidadId"
            tipo="select"
            defaultValue={inicial ? String(inicial) : ''}
            error={f.campos.oportunidadId}
            opciones={opcionesOp(oportunidades, sinOportunidad ? 'Ninguna en particular' : null)}
            ayuda="Una llamada, un WhatsApp o un correo nuestro cuentan como primera respuesta."
          />
        )}
        <Campo etiqueta="Cuándo" nombre="ocurrioEn" tipo="datetime-local" error={f.campos.ocurrioEn} ayuda="Vacío: ahora." />
        <Campo etiqueta="Qué pasó" nombre="resumen" tipo="area" rows={4} required autoFocus maxLength={4000} error={f.campos.resumen} />
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : 'Registrar'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** "+ Tarea": recordatorio con vencimiento, para uno mismo o (con permiso) para otra persona del equipo. */
export function DialogoTarea({
  abierto,
  onCerrar,
  personaId,
  oportunidades,
  equipo,
  usuarioId,
  paraOtros,
}: {
  abierto: boolean;
  onCerrar: () => void;
  personaId: number;
  oportunidades: OpcionOp[];
  equipo: { id: number; nombre: string }[];
  usuarioId: number;
  paraOtros: boolean;
}) {
  const router = useRouter();
  const f = useEnvio();
  const cerrar = () => (f.limpiar(), onCerrar());

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    void f.enviar(async () => {
      await post('/api/v1/tareas', {
        titulo: s('titulo') ?? '',
        detalle: s('detalle'),
        responsableId: paraOtros && s('responsableId') ? Number(s('responsableId')) : null,
        venceEn: aIso(s('venceEn') ?? ''),
        prioridad: s('prioridad') ?? 'normal',
        personaId,
        oportunidadId: s('oportunidadId') ? Number(s('oportunidadId')) : null,
      });
      cerrar();
      router.refresh();
    });
  };

  return (
    <Dialogo abierto={abierto} titulo="Nueva tarea" onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <Campo etiqueta="Qué hay que hacer" nombre="titulo" required autoFocus maxLength={200} error={f.campos.titulo} placeholder="Llamar para coordinar la visita" />
        <div className="f2">
          <Campo etiqueta="Vence" nombre="venceEn" tipo="datetime-local" error={f.campos.venceEn} />
          <Campo etiqueta="Prioridad" nombre="prioridad" tipo="select" defaultValue="normal" opciones={PRIORIDADES.map((p) => ({ valor: p, texto: NOMBRE_PRIORIDAD[p] }))} />
        </div>
        {paraOtros && (
          <Campo
            etiqueta="Para"
            nombre="responsableId"
            tipo="select"
            defaultValue=""
            error={f.campos.responsableId}
            opciones={[{ valor: '', texto: 'Para mí' }, ...equipo.filter((e) => e.id !== usuarioId).map((e) => ({ valor: String(e.id), texto: e.nombre }))]}
          />
        )}
        {oportunidades.length > 0 && <Campo etiqueta="Oportunidad" nombre="oportunidadId" tipo="select" defaultValue="" opciones={opcionesOp(oportunidades, 'Ninguna en particular')} />}
        <Campo etiqueta="Detalle (opcional)" nombre="detalle" tipo="area" rows={2} maxLength={1000} error={f.campos.detalle} />
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : 'Crear tarea'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** Datos de la oportunidad: título, operación, monto estimado y próxima acción. */
export function DialogoEditarOportunidad({ abierto, onCerrar, o }: { abierto: boolean; onCerrar: () => void; o: Oportunidad }) {
  const router = useRouter();
  const f = useEnvio();
  const cerrar = () => (f.limpiar(), onCerrar());

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    void f.enviar(async () => {
      await patch(`/api/v1/oportunidades/${o.id}`, {
        titulo: s('titulo'),
        operacion: s('operacion'),
        montoEstimado: s('montoEstimado'),
        moneda: s('montoEstimado') ? s('moneda') : null,
        proximaAccion: s('proximaAccion'),
        proximaAccionEn: aIso(s('proximaAccionEn') ?? ''),
      });
      cerrar();
      router.refresh();
    });
  };

  return (
    <Dialogo abierto={abierto} titulo="Editar oportunidad" onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <Campo
          etiqueta="Qué quiere"
          nombre="operacion"
          tipo="select"
          defaultValue={o.operacion}
          opciones={OPERACIONES_DE[o.embudo].map((x) => ({ valor: x, texto: NOMBRE_OPERACION_OPORTUNIDAD[x] }))}
        />
        <Campo etiqueta="Título (opcional)" nombre="titulo" maxLength={160} defaultValue={o.titulo ?? ''} error={f.campos.titulo} />
        <div className="f2">
          <Campo etiqueta="Monto estimado" nombre="montoEstimado" inputMode="decimal" maxLength={15} defaultValue={o.monto ? String(Number(o.monto)) : ''} error={f.campos.montoEstimado} ayuda="Sin puntos de miles." />
          <Campo etiqueta="Moneda" nombre="moneda" tipo="select" defaultValue={o.moneda ?? 'USD'} error={f.campos.moneda} opciones={MONEDAS.map((m) => ({ valor: m, texto: m === 'USD' ? 'Dólares (USD)' : 'Pesos ($)' }))} />
        </div>
        <div className="f2">
          <Campo etiqueta="Próxima acción" nombre="proximaAccion" maxLength={200} defaultValue={o.proximaAccion ?? ''} error={f.campos.proximaAccion} placeholder="Mandarle 3 opciones" />
          <Campo etiqueta="Para cuándo" nombre="proximaAccionEn" tipo="datetime-local" defaultValue={aLocal(o.proximaAccionEn)} error={f.campos.proximaAccionEn} />
        </div>
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** "Qué busca": la búsqueda activa de una oportunidad de demanda (para cruzarla con la cartera). */
export function DialogoBusqueda({
  abierto,
  onCerrar,
  o,
  tipos,
  amenities = [],
}: {
  abierto: boolean;
  onCerrar: () => void;
  o: Oportunidad;
  tipos: { id: number; nombre: string }[];
  amenities?: { clave: string; nombre: string }[];
}) {
  const router = useRouter();
  const f = useEnvio();
  const b = o.busquedaActiva;
  const [ubicaciones, setUbicaciones] = useState<{ id: number; nombre: string }[]>(b?.ubicaciones ?? []);
  const [buscador, setBuscador] = useState(0);
  const cerrar = () => (f.limpiar(), setUbicaciones(b?.ubicaciones ?? []), onCerrar());

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    const n = (k: string) => (s(k) ? Number(s(k)) : null);
    void f.enviar(async () => {
      await put(`/api/v1/oportunidades/${o.id}/busqueda`, {
        operacion: s('operacion'),
        moneda: s('moneda'),
        precioMinimo: s('precioMinimo'),
        precioMaximo: s('precioMaximo'),
        ambientesMin: n('ambientesMin'),
        dormitorios: n('dormitorios'),
        banosMin: n('banosMin'),
        cocherasMin: n('cocherasMin'),
        supMin: s('supMin'),
        expensasMax: s('expensasMax'),
        amenities: d.getAll('amenities').map(String),
        comentarios: s('comentarios'),
        tipos: d.getAll('tipos').map(Number),
        ubicaciones: ubicaciones.map((u) => u.id),
      });
      cerrar();
      router.refresh();
    });
  };

  return (
    <Dialogo abierto={abierto} titulo="Qué busca" onCerrar={cerrar} ancho>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="f2">
          <Campo etiqueta="Operación" nombre="operacion" tipo="select" defaultValue={b?.operacion ?? operacionPropiedad(o.operacion)} opciones={OPERACIONES.map((x) => ({ valor: x, texto: NOMBRE_OPERACION[x] }))} />
          <Campo etiqueta="Moneda" nombre="moneda" tipo="select" defaultValue={b?.moneda ?? (o.operacion === 'compra' ? 'USD' : 'ARS')} opciones={MONEDAS.map((m) => ({ valor: m, texto: m === 'USD' ? 'Dólares (USD)' : 'Pesos ($)' }))} />
        </div>
        <div className="f2">
          <Campo etiqueta="Precio desde" nombre="precioMinimo" inputMode="decimal" maxLength={15} defaultValue={b?.precioMinimo ? String(Number(b.precioMinimo)) : ''} error={f.campos.precioMinimo} />
          <Campo etiqueta="Precio hasta" nombre="precioMaximo" inputMode="decimal" maxLength={15} defaultValue={b?.precioMaximo ? String(Number(b.precioMaximo)) : ''} error={f.campos.precioMaximo} />
        </div>
        <div className="f2">
          <Campo etiqueta="Ambientes (mínimo)" nombre="ambientesMin" inputMode="numeric" maxLength={2} defaultValue={b?.ambientesMin ?? ''} error={f.campos.ambientesMin} />
          <Campo etiqueta="Dormitorios (mínimo)" nombre="dormitorios" inputMode="numeric" maxLength={2} defaultValue={b?.dormitorios ?? ''} error={f.campos.dormitorios} />
        </div>
        <div className="f2">
          <Campo etiqueta="Baños (mínimo)" nombre="banosMin" inputMode="numeric" maxLength={2} defaultValue={b?.banosMin ?? ''} error={f.campos.banosMin} />
          <Campo etiqueta="Cocheras (mínimo)" nombre="cocherasMin" inputMode="numeric" maxLength={2} defaultValue={b?.cocherasMin ?? ''} error={f.campos.cocherasMin} />
        </div>
        <div className="f2">
          <Campo etiqueta="Superficie cubierta mínima (m²)" nombre="supMin" inputMode="decimal" maxLength={10} defaultValue={b?.supMin ? String(Number(b.supMin)) : ''} error={f.campos.supMin} />
          <Campo etiqueta="Expensas máximas" nombre="expensasMax" inputMode="decimal" maxLength={15} defaultValue={b?.expensasMax ? String(Number(b.expensasMax)) : ''} error={f.campos.expensasMax} ayuda="En la misma moneda que el precio." />
        </div>
        <fieldset className="grupo">
          <legend>Tipo de propiedad</legend>
          <div className="checks">
            {tipos.map((t) => (
              <label key={t.id} className="chk">
                <input type="checkbox" name="tipos" value={t.id} defaultChecked={b?.tipos.some((x) => x.id === t.id)} />
                {t.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="grupo">
          <legend>Zonas</legend>
          {ubicaciones.length > 0 && (
            <ul className="chips-quitar" aria-label="Zonas elegidas">
              {ubicaciones.map((u) => (
                <li key={u.id} className="chip">
                  {u.nombre}
                  <button type="button" aria-label={`Quitar ${u.nombre}`} onClick={() => setUbicaciones((l) => l.filter((x) => x.id !== u.id))}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <BuscadorUbicacion
            key={buscador}
            inicial={null}
            opcional
            etiqueta="Agregar zona"
            onCambio={(id, ruta) => {
              if (id && ruta && !ubicaciones.some((u) => u.id === id)) setUbicaciones((l) => [...l, { id, nombre: ruta.split(', ')[0]! }]);
              if (id) setBuscador((n) => n + 1);
            }}
          />
        </fieldset>
        {amenities.length > 0 && (
          <fieldset className="grupo">
            <legend>Imprescindible</legend>
            <p className="ayuda">Solo lo que no negocia: si a una propiedad le falta, baja su puntaje.</p>
            <div className="checks">
              {amenities.map((a) => (
                <label key={a.clave} className="chk">
                  <input type="checkbox" name="amenities" value={a.clave} defaultChecked={b?.amenities.includes(a.clave)} />
                  {a.nombre}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Campo etiqueta="Comentarios" nombre="comentarios" tipo="area" rows={2} maxLength={1000} defaultValue={b?.comentarios ?? ''} error={f.campos.comentarios} placeholder="Lo que no entra en los campos: que sea luminoso, cerca del colegio…" />
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : 'Guardar búsqueda'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
