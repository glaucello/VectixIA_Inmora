'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { GRUPOS_AMENITY, NOMBRE_GRUPO, type Amenity, type TipoPropiedad } from '@/dominio/maestros';
import {
  CONSERVACIONES,
  DISPOSICIONES,
  LARGOS_PROPIEDAD as L,
  MONEDAS,
  NOMBRE_CONSERVACION,
  NOMBRE_OPERACION,
  NOMBRE_UBICACION_PUBLICA,
  OPERACIONES,
  ORIENTACIONES,
  PERIODO_POR_DEFECTO,
  UBICACIONES_PUBLICAS,
  type DatosPropiedad,
  type Operacion,
  type OperacionPropiedad,
  type Propiedad,
} from '@/dominio/propiedades';
import { ErrorApi, patch, post } from '@/lib/api';
import { BuscadorUbicacion } from './BuscadorUbicacion';

interface Props {
  propiedad: Propiedad | null;
  tipos: TipoPropiedad[];
  amenities: Amenity[];
  agentes: { id: number; nombre: string }[];
  /** Quien solo ve lo propio no elige captador: queda a su nombre. */
  eligeCaptador: boolean;
  puedePrecio: boolean;
  puedePublicar: boolean;
  soloLectura?: boolean;
}

const PERIODOS_DE: Record<Operacion, { valor: string; texto: string }[]> = {
  venta: [{ valor: 'total', texto: 'Total' }],
  alquiler: [{ valor: 'mensual', texto: 'Por mes' }],
  alquiler_temporario: [
    { valor: 'diario', texto: 'Por día' },
    { valor: 'semanal', texto: 'Por semana' },
    { valor: 'mensual', texto: 'Por mes' },
  ],
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ');
const opciones = (vals: readonly string[], nombres?: Record<string, string>) => [{ valor: '', texto: 'Sin dato' }, ...vals.map((v) => ({ valor: v, texto: nombres?.[v] ?? capital(v) }))];

/** "1.250,50" o "1250.5" → 1250.5; vacío → null. */
function numero(v: FormDataEntryValue | null): number | null {
  const t = String(v ?? '').trim();
  if (!t) return null;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/\.(?=\d{3}(\D|$))/g, ''));
  return Number.isFinite(n) ? n : NaN;
}
const textoONulo = (v: FormDataEntryValue | null) => String(v ?? '').trim() || null;

export function FormPropiedad(p: Props) {
  const router = useRouter();
  const f = useEnvio();
  const x = p.propiedad;
  const [ubicacionId, setUbicacionId] = useState<number | null>(x?.ubicacionId ?? null);
  const [ops, setOps] = useState<Partial<Record<Operacion, OperacionPropiedad>>>(() =>
    Object.fromEntries((x?.operaciones ?? [{ operacion: 'venta', precio: null, moneda: 'USD', precioVisible: true, periodo: 'total', publicada: true, condiciones: null }]).map((o) => [o.operacion, o])),
  );
  const [aEstrenar, setAEstrenar] = useState(x?.aEstrenar ?? false);
  const precioBloqueado = x !== null && !p.puedePrecio;
  const err = (c: string) => f.campos[c];

  const conmutarOp = (op: Operacion) =>
    setOps((o) => {
      const { [op]: previa, ...resto } = o;
      if (previa) return resto;
      return { ...o, [op]: { operacion: op, precio: null, moneda: op === 'venta' ? 'USD' : 'ARS', precioVisible: true, periodo: PERIODO_POR_DEFECTO[op], publicada: true, condiciones: null } };
    });
  const cambiarOp = (op: Operacion, cambio: Partial<OperacionPropiedad>) => setOps((o) => ({ ...o, [op]: { ...o[op]!, ...cambio } }));

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const datos: Omit<DatosPropiedad, 'captadorId'> & { captadorId?: number | null } = {
      tipoId: Number(d.get('tipoId')),
      ubicacionId: ubicacionId ?? 0,
      titulo: textoONulo(d.get('titulo')),
      descripcion: textoONulo(d.get('descripcion')),
      calle: textoONulo(d.get('calle')),
      altura: textoONulo(d.get('altura')),
      piso: textoONulo(d.get('piso')),
      depto: textoONulo(d.get('depto')),
      entreCalles: textoONulo(d.get('entreCalles')),
      codigoPostal: textoONulo(d.get('codigoPostal')),
      ubicacionPublica: String(d.get('ubicacionPublica')) as DatosPropiedad['ubicacionPublica'],
      ambientes: numero(d.get('ambientes')),
      dormitorios: numero(d.get('dormitorios')),
      banos: numero(d.get('banos')),
      toilettes: numero(d.get('toilettes')),
      cocheras: numero(d.get('cocheras')),
      supTotal: numero(d.get('supTotal')),
      supCubierta: numero(d.get('supCubierta')),
      supSemicubierta: numero(d.get('supSemicubierta')),
      supTerreno: numero(d.get('supTerreno')),
      aEstrenar,
      antiguedad: aEstrenar ? null : numero(d.get('antiguedad')),
      disposicion: (textoONulo(d.get('disposicion')) as DatosPropiedad['disposicion']) ?? null,
      orientacion: (textoONulo(d.get('orientacion')) as DatosPropiedad['orientacion']) ?? null,
      conservacion: (textoONulo(d.get('conservacion')) as DatosPropiedad['conservacion']) ?? null,
      expensas: numero(d.get('expensas')),
      expensasExtra: numero(d.get('expensasExtra')),
      monedaExpensas: (textoONulo(d.get('monedaExpensas')) as DatosPropiedad['monedaExpensas']) ?? null,
      responsableId: Number(d.get('responsableId')) || null,
      destacada: d.get('destacada') === 'on',
      videoUrl: textoONulo(d.get('videoUrl')),
      tour360Url: textoONulo(d.get('tour360Url')),
      // Precio y condiciones se leen del formulario (Enter envía sin pasar por onBlur); los bloqueados no vienen.
      operaciones: OPERACIONES.filter((o) => ops[o]).map((o) => ({
        ...ops[o]!,
        ...(d.has(`precio-${o}`) ? { precio: numero(d.get(`precio-${o}`)) } : {}),
        condiciones: textoONulo(d.get(`condiciones-${o}`)),
      })),
      amenities: d.getAll('amenities').map(Number),
    };
    if (p.eligeCaptador) datos.captadorId = Number(d.get('captadorId')) || null;
    const malos = Object.entries(datos).filter(([, v]) => typeof v === 'number' && Number.isNaN(v)).map(([k]) => k);
    datos.operaciones.forEach((o, i) => Number.isNaN(o.precio) && malos.push(`operaciones.${i}.precio`));
    void f.enviar(async () => {
      if (malos.length) throw new ErrorApi(400, 'validacion', 'Revisá los números marcados.', malos.map((campo) => ({ campo, mensaje: 'Escribí solo números (por ejemplo 1.250,50).' })));
      if (!ubicacionId) throw new ErrorApi(400, 'validacion', 'Elegí la ubicación de la lista.', [{ campo: 'ubicacionId', mensaje: 'Elegí la ubicación de la lista.' }]);
      if (x) {
        await patch(`/api/v1/propiedades/${x.id}`, datos);
        router.refresh();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const r = await post<{ id: number; codigo: string }>('/api/v1/propiedades', datos);
        router.push(`/propiedades/${r.id}?creada=1`);
      }
    });
  };

  const tiposVisibles = p.tipos.filter((t) => t.activo || t.id === x?.tipoId);
  const amenVisibles = p.amenities.filter((a) => a.activo || x?.amenities.includes(a.id));

  return (
    <form className="form-prop" onSubmit={enviar} noValidate>
      <fieldset disabled={p.soloLectura} style={{ border: 0, padding: 0, margin: 0, display: 'contents' }}>
        <section className="card" aria-labelledby="sec-principal">
          <h2 id="sec-principal">Datos principales</h2>
          <div className="campos">
            <div className="doble">
              <Campo tipo="select" etiqueta="Tipo de propiedad" nombre="tipoId" defaultValue={String(x?.tipoId ?? tiposVisibles[0]?.id ?? '')} opciones={tiposVisibles.map((t) => ({ valor: String(t.id), texto: t.nombre }))} error={err('tipoId')} />
            </div>
            <div className="doble">
              <BuscadorUbicacion inicial={x ? { id: x.ubicacionId, ruta: x.ubicacion } : null} onCambio={setUbicacionId} error={err('ubicacionId')} />
            </div>
            <div className="ancho">
              <Campo etiqueta="Título (opcional)" nombre="titulo" maxLength={L.titulo} defaultValue={x?.titulo ?? ''} ayuda="Si lo dejás vacío se arma solo: “Departamento 3 ambientes en Palermo”." error={err('titulo')} />
            </div>
            <div className="ancho">
              <Campo tipo="area" etiqueta="Descripción" nombre="descripcion" maxLength={L.descripcion} defaultValue={x?.descripcion ?? ''} error={err('descripcion')} />
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="sec-operaciones">
          <h2 id="sec-operaciones">Operaciones y precios</h2>
          <p className="note">
            Una propiedad puede ofrecerse en venta y alquiler a la vez, cada una con su precio. Sin precio, el portal muestra “Consultar”.
            {precioBloqueado && ' No tenés permiso para cambiar precios: los ves pero no los podés modificar.'}
          </p>
          {err('operaciones') && <AvisoError>{err('operaciones')}</AvisoError>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {OPERACIONES.map((op, i) => {
              const o = ops[op];
              return (
                <div key={op} className={o ? 'operacion on' : 'operacion'}>
                  <label className="check">
                    <input type="checkbox" checked={!!o} onChange={() => conmutarOp(op)} disabled={precioBloqueado && !!o?.precio} />
                    <b>{NOMBRE_OPERACION[op]}</b>
                  </label>
                  {o && (
                    <div className="campos">
                      <Campo
                        etiqueta="Precio"
                        nombre={`precio-${op}`}
                        inputMode="decimal"
                        autoComplete="off"
                        disabled={precioBloqueado}
                        defaultValue={o.precio === null ? '' : o.precio.toLocaleString('es-AR')}
                        onBlur={(e) => cambiarOp(op, { precio: numero(e.currentTarget.value) })}
                        error={err(`operaciones.${OPERACIONES.filter((z) => ops[z]).indexOf(op)}.precio`)}
                        ayuda={i === 0 ? 'Vacío = consultar.' : undefined}
                      />
                      <Campo tipo="select" etiqueta="Moneda" nombre={`moneda-${op}`} disabled={precioBloqueado} value={o.moneda} onChange={(e) => cambiarOp(op, { moneda: e.currentTarget.value as OperacionPropiedad['moneda'] })} opciones={MONEDAS.map((m) => ({ valor: m, texto: m === 'USD' ? 'Dólares (USD)' : 'Pesos (ARS)' }))} />
                      <Campo tipo="select" etiqueta="Período" nombre={`periodo-${op}`} value={o.periodo} onChange={(e) => cambiarOp(op, { periodo: e.currentTarget.value as OperacionPropiedad['periodo'] })} opciones={PERIODOS_DE[op]} />
                      <div className="doble">
                        <Campo etiqueta="Condiciones (opcional)" nombre={`condiciones-${op}`} maxLength={L.condiciones} placeholder="Acepta permuta, apto crédito…" defaultValue={o.condiciones ?? ''} onBlur={(e) => cambiarOp(op, { condiciones: e.currentTarget.value.trim() || null })} />
                      </div>
                      <label className="check">
                        <input type="checkbox" checked={!o.precioVisible} onChange={(e) => cambiarOp(op, { precioVisible: !e.currentTarget.checked })} />
                        <span>Mostrar “Consultar” en vez del precio</span>
                      </label>
                      {p.puedePublicar && (
                        <label className="check">
                          <input type="checkbox" checked={o.publicada} onChange={(e) => cambiarOp(op, { publicada: e.currentTarget.checked })} />
                          <span>Mostrar esta operación en el portal</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="card" aria-labelledby="sec-direccion">
          <h2 id="sec-direccion">Dirección</h2>
          <p className="note">La dirección exacta es privada: el portal nunca la muestra.</p>
          <div className="campos">
            <div className="doble">
              <Campo etiqueta="Calle" nombre="calle" maxLength={L.calle} defaultValue={x?.calle ?? ''} autoComplete="off" error={err('calle')} />
            </div>
            <Campo etiqueta="Altura" nombre="altura" maxLength={L.altura} defaultValue={x?.altura ?? ''} autoComplete="off" error={err('altura')} />
            <Campo etiqueta="Piso" nombre="piso" maxLength={L.piso} defaultValue={x?.piso ?? ''} autoComplete="off" error={err('piso')} />
            <Campo etiqueta="Depto." nombre="depto" maxLength={L.depto} defaultValue={x?.depto ?? ''} autoComplete="off" error={err('depto')} />
            <Campo etiqueta="Código postal" nombre="codigoPostal" maxLength={L.codigoPostal} defaultValue={x?.codigoPostal ?? ''} autoComplete="off" error={err('codigoPostal')} />
            <div className="doble">
              <Campo etiqueta="Entre calles" nombre="entreCalles" maxLength={L.entreCalles} defaultValue={x?.entreCalles ?? ''} autoComplete="off" error={err('entreCalles')} />
            </div>
            <div className="doble">
              <Campo
                tipo="select"
                etiqueta="Ubicación en el mapa del portal"
                nombre="ubicacionPublica"
                defaultValue={x?.ubicacionPublica ?? 'aproximada'}
                opciones={UBICACIONES_PUBLICAS.map((u) => ({ valor: u, texto: NOMBRE_UBICACION_PUBLICA[u] }))}
                ayuda="Aproximada protege al propietario: el pin se corre unos metros, siempre igual."
              />
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="sec-caracteristicas">
          <h2 id="sec-caracteristicas">Características</h2>
          <div className="campos">
            {(
              [
                ['ambientes', 'Ambientes'],
                ['dormitorios', 'Dormitorios'],
                ['banos', 'Baños'],
                ['toilettes', 'Toilettes'],
                ['cocheras', 'Cocheras'],
              ] as const
            ).map(([k, t]) => (
              <Campo key={k} etiqueta={t} nombre={k} inputMode="numeric" defaultValue={x?.[k] ?? ''} autoComplete="off" error={err(k)} />
            ))}
            {(
              [
                ['supTotal', 'Sup. total (m²)'],
                ['supCubierta', 'Sup. cubierta (m²)'],
                ['supSemicubierta', 'Sup. semicubierta (m²)'],
                ['supTerreno', 'Sup. terreno (m²)'],
              ] as const
            ).map(([k, t]) => (
              <Campo key={k} etiqueta={t} nombre={k} inputMode="decimal" defaultValue={x?.[k]?.toLocaleString('es-AR') ?? ''} autoComplete="off" error={err(k)} />
            ))}
            <label className="check">
              <input type="checkbox" checked={aEstrenar} onChange={(e) => setAEstrenar(e.currentTarget.checked)} />
              <span>A estrenar</span>
            </label>
            {!aEstrenar && <Campo etiqueta="Antigüedad (años)" nombre="antiguedad" inputMode="numeric" defaultValue={x?.antiguedad ?? ''} error={err('antiguedad')} />}
            <Campo tipo="select" etiqueta="Disposición" nombre="disposicion" defaultValue={x?.disposicion ?? ''} opciones={opciones(DISPOSICIONES)} />
            <Campo tipo="select" etiqueta="Orientación" nombre="orientacion" defaultValue={x?.orientacion ?? ''} opciones={opciones(ORIENTACIONES)} />
            <Campo tipo="select" etiqueta="Estado de conservación" nombre="conservacion" defaultValue={x?.conservacion ?? ''} opciones={opciones(CONSERVACIONES, NOMBRE_CONSERVACION)} />
            <Campo etiqueta="Expensas" nombre="expensas" inputMode="decimal" defaultValue={x?.expensas?.toLocaleString('es-AR') ?? ''} error={err('expensas')} />
            <Campo etiqueta="Expensas extraordinarias" nombre="expensasExtra" inputMode="decimal" defaultValue={x?.expensasExtra?.toLocaleString('es-AR') ?? ''} error={err('expensasExtra')} />
            <Campo tipo="select" etiqueta="Moneda de expensas" nombre="monedaExpensas" defaultValue={x?.monedaExpensas ?? 'ARS'} opciones={[{ valor: 'ARS', texto: 'Pesos (ARS)' }, { valor: 'USD', texto: 'Dólares (USD)' }]} error={err('monedaExpensas')} />
          </div>

          {GRUPOS_AMENITY.map((g) => {
            const lista = amenVisibles.filter((a) => a.grupo === g);
            if (!lista.length) return null;
            return (
              <fieldset key={g} className="grupo" style={{ marginTop: 16 }}>
                <legend>{NOMBRE_GRUPO[g]}</legend>
                <div className="amenities">
                  {lista.map((a) => (
                    <label key={a.id} className="check">
                      <input type="checkbox" name="amenities" value={a.id} defaultChecked={x?.amenities.includes(a.id)} />
                      <span>{a.nombre}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </section>

        <section className="card" aria-labelledby="sec-gestion">
          <h2 id="sec-gestion">Gestión</h2>
          <div className="campos">
            {p.eligeCaptador && (
              <div className="doble">
                <Campo tipo="select" etiqueta="Captador" nombre="captadorId" defaultValue={String(x?.captadorId ?? '')} opciones={[{ valor: '', texto: x ? 'Sin captador' : 'Yo' }, ...p.agentes.map((a) => ({ valor: String(a.id), texto: a.nombre }))]} error={err('captadorId')} />
              </div>
            )}
            <div className="doble">
              <Campo tipo="select" etiqueta="Responsable (si no es el captador)" nombre="responsableId" defaultValue={String(x?.responsableId ?? '')} opciones={[{ valor: '', texto: 'El captador' }, ...p.agentes.map((a) => ({ valor: String(a.id), texto: a.nombre }))]} error={err('responsableId')} />
            </div>
            <div className="doble">
              <Campo tipo="url" etiqueta="Video (opcional)" nombre="videoUrl" placeholder="https://youtube.com/…" defaultValue={x?.videoUrl ?? ''} error={err('videoUrl')} />
            </div>
            <div className="doble">
              <Campo tipo="url" etiqueta="Recorrido 360° (opcional)" nombre="tour360Url" placeholder="https://…" defaultValue={x?.tour360Url ?? ''} error={err('tour360Url')} />
            </div>
            <label className="check">
              <input type="checkbox" name="destacada" defaultChecked={x?.destacada} />
              <span>Destacada en el portal</span>
            </label>
          </div>
        </section>
      </fieldset>

      {!p.soloLectura && (
        <div className="pie-form">
          {f.error && <AvisoError>{f.error}</AvisoError>}
          <button type="button" className="btn" onClick={() => (x ? window.location.reload() : router.push('/propiedades'))}>
            {x ? 'Descartar cambios' : 'Cancelar'}
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : x ? 'Guardar cambios' : 'Crear propiedad'}
          </button>
        </div>
      )}
    </form>
  );
}
