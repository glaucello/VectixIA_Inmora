'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CampoUbicacion, type UbicacionElegida } from '@/components/portal/CampoUbicacion';
import { NOMBRE_OPERACION } from '@/dominio/propiedades';
import { aNumero, OPERACIONES_DUENO, type OpcionesAlta } from '@/dominio/propietarios';
import { api, ErrorApi } from '@/lib/api';

type Operacion = (typeof OPERACIONES_DUENO)[number];

interface Borrador {
  operacion: Operacion | null;
  tipoId: number | null;
  ubicacion: UbicacionElegida | null;
  calle: string;
  altura: string;
  piso: string;
  depto: string;
  ambientes: string;
  dormitorios: string;
  banos: string;
  cocheras: string;
  supCubierta: string;
  supTotal: string;
  antiguedad: string;
  expensas: string;
  amenities: number[];
  preferencia: 'tasar' | 'propio' | null;
  precio: string;
  moneda: 'USD' | 'ARS';
  descripcion: string;
  telefono: string;
}

const VACIO: Borrador = {
  operacion: null,
  tipoId: null,
  ubicacion: null,
  calle: '',
  altura: '',
  piso: '',
  depto: '',
  ambientes: '',
  dormitorios: '',
  banos: '',
  cocheras: '',
  supCubierta: '',
  supTotal: '',
  antiguedad: '',
  expensas: '',
  amenities: [],
  preferencia: null,
  precio: '',
  moneda: 'USD',
  descripcion: '',
  telefono: '',
};

const PASOS = ['Qué querés hacer', 'Dónde está', 'Cómo es', 'Precio', 'Revisá y enviá'] as const;
const VERBO: Record<Operacion, string> = { venta: 'Vender', alquiler: 'Alquilar', alquiler_temporario: 'Alquilar por temporada' };

/** Paso al que pertenece cada campo (para volver ahí si el servidor marca un error). */
const PASO_DE: Record<string, number> = {
  operacion: 0,
  tipoId: 0,
  ubicacionId: 1,
  calle: 1,
  altura: 1,
  piso: 1,
  depto: 1,
  ambientes: 2,
  dormitorios: 2,
  banos: 2,
  cocheras: 2,
  supCubierta: 2,
  supTotal: 2,
  antiguedad: 2,
  expensas: 2,
  amenities: 2,
  preferencia: 3,
  precio: 3,
  moneda: 3,
  descripcion: 4,
  telefono: 4,
};

/** "Publicá tu propiedad": cinco pasos cortos. Lo que se envía queda en revisión; nunca se publica solo. */
export function AsistentePublicar({ opciones }: { opciones: OpcionesAlta }) {
  const router = useRouter();
  const [paso, setPaso] = useState(0);
  const [b, setB] = useState<Borrador>(VACIO);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primera = useRef(true);
  const tipo = opciones.tipos.find((t) => t.id === b.tipoId) ?? null;

  useEffect(() => {
    // Al cambiar de paso, el foco va al título (los lectores de pantalla anuncian dónde estás).
    if (primera.current) {
      primera.current = false;
      return;
    }
    titulo.current?.focus();
  }, [paso]);

  const poner = <K extends keyof Borrador>(k: K, v: Borrador[K]) => {
    setB((x) => ({ ...x, [k]: v }));
    setErrores((e) => {
      const clave = k === 'ubicacion' ? 'ubicacionId' : k;
      if (!e[clave]) return e;
      const { [clave]: _quitado, ...resto } = e;
      return resto;
    });
  };

  function revisar(n: number): Record<string, string> {
    const e: Record<string, string> = {};
    const numero = (k: keyof Borrador, max: number, entero = true) => {
      const v = aNumero(String(b[k]));
      if (v === null) return;
      if (Number.isNaN(v) || v < 0 || v > max || (entero && !Number.isInteger(v))) e[k] = entero ? 'Escribí un número entero.' : 'Escribí un número.';
    };
    if (n === 0) {
      if (!b.operacion) e.operacion = 'Elegí qué querés hacer.';
      if (!b.tipoId) e.tipoId = 'Elegí el tipo de propiedad.';
    } else if (n === 1) {
      if (!b.ubicacion) e.ubicacionId = 'Elegí el barrio o la localidad de la lista.';
      if (b.calle.trim().length < 2) e.calle = 'Escribí la calle.';
      if (!b.altura.trim()) e.altura = 'Escribí la altura.';
    } else if (n === 2) {
      numero('ambientes', 50);
      numero('dormitorios', 50);
      numero('banos', 50);
      numero('cocheras', 50);
      numero('antiguedad', 300);
      numero('supCubierta', 100_000, false);
      numero('supTotal', 10_000_000, false);
      numero('expensas', 1e10, false);
      const c = aNumero(b.supCubierta);
      const t = aNumero(b.supTotal);
      if (!e.supTotal && c !== null && t !== null && t < c) e.supTotal = 'La superficie total no puede ser menor que la cubierta.';
    } else if (n === 3) {
      if (!b.preferencia) e.preferencia = 'Elegí una opción.';
      if (b.preferencia === 'propio') {
        const v = aNumero(b.precio);
        if (v === null || Number.isNaN(v) || v <= 0) e.precio = 'Escribí el precio que querés pedir.';
      }
    }
    return e;
  }

  function siguiente() {
    const e = revisar(paso);
    setErrores(e);
    if (Object.keys(e).length) {
      // El foco va al primer campo con error.
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.asistente [aria-invalid="true"], .asistente fieldset[aria-describedby] input')?.focus());
      return;
    }
    setPaso((p) => Math.min(p + 1, PASOS.length - 1));
  }

  async function enviar() {
    for (let n = 0; n < 4; n++) {
      const e = revisar(n);
      if (Object.keys(e).length) {
        setErrores(e);
        setPaso(n);
        return;
      }
    }
    const num = (s: string) => aNumero(s);
    setEnviando(true);
    setErrorGeneral(null);
    try {
      const r = await api<{ codigo: string }>('/api/v1/portal/mis-propiedades', {
        method: 'POST',
        sinRenovar: true,
        body: JSON.stringify({
          operacion: b.operacion,
          tipoId: b.tipoId,
          ubicacionId: b.ubicacion?.id,
          calle: b.calle,
          altura: b.altura,
          piso: b.piso || null,
          depto: b.depto || null,
          ambientes: tipo?.usaAmbientes ? num(b.ambientes) : null,
          dormitorios: num(b.dormitorios),
          banos: num(b.banos),
          cocheras: num(b.cocheras),
          supCubierta: num(b.supCubierta),
          supTotal: num(b.supTotal),
          antiguedad: num(b.antiguedad),
          amenities: b.amenities,
          preferencia: b.preferencia,
          precio: b.preferencia === 'propio' ? num(b.precio) : null,
          moneda: b.moneda,
          expensas: num(b.expensas),
          descripcion: b.descripcion || null,
          telefono: b.telefono || null,
        }),
      });
      router.replace(`/mi-cuenta?publicada=${r.codigo}#propiedades`);
      router.refresh();
    } catch (e) {
      if (e instanceof ErrorApi && e.campos?.length) {
        const campos = Object.fromEntries(e.campos.map((c) => [c.campo, c.mensaje]));
        setErrores(campos);
        setPaso(Math.min(...Object.keys(campos).map((k) => PASO_DE[k] ?? 4)));
      } else if (e instanceof ErrorApi && e.estado === 401) {
        setErrorGeneral('Tu sesión venció. Ingresá de nuevo y volvé a cargarla.');
      } else {
        setErrorGeneral(e instanceof Error ? e.message : 'No se pudo enviar. Probá de nuevo.');
      }
      setEnviando(false);
    }
  }

  const err = (k: string) =>
    errores[k] ? (
      <span id={`e-${k}`} className="error">
        {errores[k]}
      </span>
    ) : null;
  const props = (k: keyof Borrador) => ({
    id: `c-${k}`,
    name: k,
    value: String(b[k]),
    onChange: (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => poner(k, ev.target.value as never),
    'aria-invalid': errores[k] ? true : undefined,
    'aria-describedby': errores[k] ? `e-${k}` : undefined,
  });
  const campo = (k: keyof Borrador, etiqueta: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, ayuda?: string) => (
    <div className="fld">
      <label htmlFor={`c-${k}`}>{etiqueta}</label>
      <input type="text" {...props(k)} {...extra} />
      {ayuda && !errores[k] && <span className="ayuda">{ayuda}</span>}
      {err(k)}
    </div>
  );

  return (
    <div className="asistente">
      <ol className="pasos-alta" aria-label="Pasos">
        {PASOS.map((t, i) => (
          <li key={t} className={i === paso ? 'actual' : i < paso ? 'hecho' : undefined} aria-current={i === paso ? 'step' : undefined}>
            <span className="num">{i + 1}</span>
            <span className="txt">{t}</span>
          </li>
        ))}
      </ol>

      <form
        className="card stk"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          if (paso < PASOS.length - 1) siguiente();
          else void enviar();
        }}
      >
        <h2 ref={titulo} tabIndex={-1}>
          <span className="sr-only">
            Paso {paso + 1} de {PASOS.length}:{' '}
          </span>
          {PASOS[paso]}
        </h2>

        {paso === 0 && (
          <>
            <fieldset className="opciones-grandes" aria-describedby={errores.operacion ? 'e-operacion' : undefined}>
              <legend>¿Qué querés hacer con tu propiedad?</legend>
              {OPERACIONES_DUENO.map((o) => (
                <label key={o} className={b.operacion === o ? 'on' : undefined}>
                  <input type="radio" name="operacion" value={o} checked={b.operacion === o} onChange={() => poner('operacion', o)} />
                  {VERBO[o]}
                </label>
              ))}
              {err('operacion')}
            </fieldset>
            <div className="fld">
              <label htmlFor="c-tipoId">Tipo de propiedad</label>
              <select
                id="c-tipoId"
                value={b.tipoId ?? ''}
                onChange={(e) => poner('tipoId', e.target.value ? Number(e.target.value) : null)}
                aria-invalid={errores.tipoId ? true : undefined}
                aria-describedby={errores.tipoId ? 'e-tipoId' : undefined}
              >
                <option value="">Elegí uno</option>
                {opciones.tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
              {err('tipoId')}
            </div>
          </>
        )}

        {paso === 1 && (
          <>
            <CampoUbicacion inicial={b.ubicacion} onCambio={(u) => poner('ubicacion', u)} todas error={errores.ubicacionId} />
            <div className="f2">
              {campo('calle', 'Calle', { autoComplete: 'address-line1', maxLength: 120 })}
              {campo('altura', 'Altura', { inputMode: 'numeric', maxLength: 10 })}
            </div>
            <div className="f2">
              {campo('piso', 'Piso (opcional)', { maxLength: 10 })}
              {campo('depto', 'Depto. (opcional)', { maxLength: 10 })}
            </div>
            <p className="note">La dirección exacta no se publica: en el sitio se muestra la zona aproximada.</p>
          </>
        )}

        {paso === 2 && (
          <>
            <p className="note">Completá lo que sepas. Lo demás lo vemos con tu agente.</p>
            <div className="f3">
              {tipo?.usaAmbientes !== false && campo('ambientes', 'Ambientes', { inputMode: 'numeric', maxLength: 3 })}
              {campo('dormitorios', 'Dormitorios', { inputMode: 'numeric', maxLength: 3 })}
              {campo('banos', 'Baños', { inputMode: 'numeric', maxLength: 3 })}
              {campo('cocheras', 'Cocheras', { inputMode: 'numeric', maxLength: 3 })}
              {campo('supCubierta', 'Sup. cubierta (m²)', { inputMode: 'decimal', maxLength: 10 })}
              {campo('supTotal', 'Sup. total (m²)', { inputMode: 'decimal', maxLength: 12 })}
              {campo('antiguedad', 'Antigüedad (años)', { inputMode: 'numeric', maxLength: 3 })}
              {campo('expensas', 'Expensas por mes ($)', { inputMode: 'decimal', maxLength: 14 })}
            </div>
            {opciones.amenities.length > 0 && (
              <fieldset className="checks">
                <legend>Tiene</legend>
                {opciones.amenities.map((a) => (
                  <label key={a.id} className="chk">
                    <input
                      type="checkbox"
                      checked={b.amenities.includes(a.id)}
                      onChange={(e) => poner('amenities', e.target.checked ? [...b.amenities, a.id] : b.amenities.filter((x) => x !== a.id))}
                    />
                    {a.nombre}
                  </label>
                ))}
              </fieldset>
            )}
          </>
        )}

        {paso === 3 && (
          <>
            <fieldset className="opciones-grandes" aria-describedby={errores.preferencia ? 'e-preferencia' : undefined}>
              <legend>¿Cuánto querés pedir?</legend>
              <label className={b.preferencia === 'tasar' ? 'on' : undefined}>
                <input type="radio" name="preferencia" checked={b.preferencia === 'tasar'} onChange={() => poner('preferencia', 'tasar')} />
                <span>
                  Quiero que me la tasen
                  <span className="note">Tu agente la visita y te propone un valor según operaciones reales de la zona.</span>
                </span>
              </label>
              <label className={b.preferencia === 'propio' ? 'on' : undefined}>
                <input type="radio" name="preferencia" checked={b.preferencia === 'propio'} onChange={() => poner('preferencia', 'propio')} />
                <span>
                  Ya sé cuánto pedir
                  <span className="note">Lo revisamos con vos antes de publicarla.</span>
                </span>
              </label>
              {err('preferencia')}
            </fieldset>
            {b.preferencia === 'propio' && (
              <div className="f2 precio-dueno">
                {campo('precio', b.operacion === 'venta' ? 'Precio' : 'Precio por mes', { inputMode: 'decimal', maxLength: 16 })}
                <div className="fld">
                  <label htmlFor="c-moneda">Moneda</label>
                  <select id="c-moneda" value={b.moneda} onChange={(e) => poner('moneda', e.target.value as 'USD' | 'ARS')}>
                    <option value="USD">Dólares (USD)</option>
                    <option value="ARS">Pesos ($)</option>
                  </select>
                </div>
              </div>
            )}
          </>
        )}

        {paso === 4 && (
          <>
            <dl className="datos resumen-alta">
              <div>
                <dt>Operación</dt>
                <dd>{b.operacion ? NOMBRE_OPERACION[b.operacion] : ''}</dd>
              </div>
              <div>
                <dt>Propiedad</dt>
                <dd>
                  {tipo?.nombre} en {b.ubicacion?.ruta}
                </dd>
              </div>
              <div>
                <dt>Dirección</dt>
                <dd>{[`${b.calle} ${b.altura}`, b.piso && `piso ${b.piso}`, b.depto && `depto. ${b.depto}`].filter(Boolean).join(', ')}</dd>
              </div>
              <div>
                <dt>Precio</dt>
                <dd>{b.preferencia === 'tasar' ? 'A tasar' : `${b.moneda === 'USD' ? 'USD' : '$'} ${b.precio}`}</dd>
              </div>
            </dl>
            <div className="fld">
              <label htmlFor="c-descripcion">Algo que quieras contarnos (opcional)</label>
              <textarea {...props('descripcion')} rows={4} maxLength={3000} placeholder="Lo que más te gusta de la propiedad, si está ocupada, desde cuándo se puede visitar…" />
              {err('descripcion')}
            </div>
            {campo('telefono', 'Teléfono para coordinar (opcional)', { type: 'tel', autoComplete: 'tel', maxLength: 40 }, 'Con código de área. Lo usa solo tu agente.')}
            <p className="note">Al enviarla, la revisamos y te contactamos para coordinar las fotos. No se publica hasta que la aprobemos.</p>
          </>
        )}

        {errorGeneral && (
          <p className="aviso" role="alert">
            {errorGeneral}
          </p>
        )}
        <div className="acciones">
          {paso > 0 && (
            <button type="button" className="btn" onClick={() => setPaso((p) => p - 1)} disabled={enviando}>
              Volver
            </button>
          )}
          <button type="submit" className="btn p" disabled={enviando}>
            {paso < PASOS.length - 1 ? 'Seguir' : enviando ? 'Enviando…' : 'Enviar para revisión'}
          </button>
        </div>
      </form>
    </div>
  );
}
