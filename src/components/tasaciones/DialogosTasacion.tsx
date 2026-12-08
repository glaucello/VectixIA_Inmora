'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { fechaAr, horaAr, sumarDias } from '@/dominio/agenda';
import { DURACIONES_TASACION, NOMBRE_OPERACION_TASACION, OPERACIONES_TASACION, type OperacionTasacion } from '@/dominio/tasaciones';
import { ErrorApi, patch, post } from '@/lib/api';
import { BuscadorUbicacion } from '../propiedades/BuscadorUbicacion';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

/** Número escrito a la argentina: "150.000" → 150000, "85,5" → 85.5, "1.180,50" → 1180.5 (NaN si no se entiende). */
export function aNumero(s: string): number | null {
  let t = s.trim().replace(/\s|USD|US\$|\$/gi, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

/** Lee varios números de un formulario; si alguno no se entiende, corta con el error en ese campo. */
export function leerNumeros<K extends string>(valores: Record<K, string>): Record<K, number | null> {
  const r = {} as Record<K, number | null>;
  const malos: { campo: string; mensaje: string }[] = [];
  for (const k of Object.keys(valores) as K[]) {
    const n = aNumero(valores[k]);
    if (n !== null && (Number.isNaN(n) || n < 0)) malos.push({ campo: k, mensaje: 'Escribí solo el número (por ejemplo, 150000 o 85,5).' });
    r[k] = n;
  }
  if (malos.length) throw new ErrorApi(400, 'numero_invalido', 'Revisá los números marcados.', malos);
  return r;
}

/** Al revés: para precargar un campo (sin separador de miles, con coma decimal). */
export const aTexto = (n: number | null) => (n === null ? '' : n.toLocaleString('es-AR', { useGrouping: false, maximumFractionDigits: 2 }));

const opcionesDuracion = (actual: number) => {
  const base = DURACIONES_TASACION.map((m) => ({ valor: String(m), texto: m < 60 ? `${m} minutos` : m === 60 ? '1 hora' : m === 90 ? '1 hora y media' : `${m / 60} horas` }));
  return base.some((o) => o.valor === String(actual)) ? base : [{ valor: String(actual), texto: `${actual} minutos` }, ...base];
};

const opcionesTasador = (tasadores: { id: number; nombre: string }[], usuarioId: number) => tasadores.map((t) => ({ valor: String(t.id), texto: t.id === usuarioId ? `${t.nombre} (vos)` : t.nombre }));

/** Agendar la tasación de una oportunidad de captación. Si todavía no tiene propiedad, la crea en borrador. */
export function DialogoAgendarTasacion({
  abierto,
  onCerrar,
  oportunidadId,
  operacion,
  propiedad,
  tipos,
  tasadores,
  usuarioId,
  duracionMin,
}: {
  abierto: boolean;
  onCerrar: () => void;
  oportunidadId: number;
  operacion: OperacionTasacion;
  /** La propiedad que ya tiene la oportunidad (si no, se cargan los datos para crearla). */
  propiedad: { codigo: string } | null;
  tipos: { id: number; nombre: string }[];
  tasadores: { id: number; nombre: string }[];
  usuarioId: number;
  duracionMin: number;
}) {
  const router = useRouter();
  const f = useEnvio();
  const [ubicacionId, setUbicacionId] = useState<number | null>(null);
  const cerrar = () => (f.limpiar(), onCerrar());
  const tasadorInicial = tasadores.some((t) => t.id === usuarioId) ? usuarioId : (tasadores[0]?.id ?? '');

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim();
    const nulo = (k: string) => s(k) || null;
    void f.enviar(async () => {
      const n = leerNumeros({ valorPretendido: s('valorPretendido'), 'propiedad.supCubierta': s('supCubierta') });
      await post(`/api/v1/oportunidades/${oportunidadId}/tasacion`, {
        operacion: s('operacion'),
        fecha: s('fecha'),
        hora: s('hora'),
        duracionMin: Number(s('duracionMin')),
        tasadorId: s('tasadorId') ? Number(s('tasadorId')) : null,
        moneda: s('moneda'),
        valorPretendido: n.valorPretendido,
        propiedad: propiedad
          ? null
          : {
              tipoId: Number(s('tipoId')) || 0,
              ubicacionId: ubicacionId ?? 0,
              calle: s('calle'),
              altura: nulo('altura'),
              piso: nulo('piso'),
              depto: nulo('depto'),
              supCubierta: n['propiedad.supCubierta'],
              ambientes: s('ambientes') ? Number(s('ambientes')) : null,
            },
      });
      cerrar();
      router.refresh();
    });
  };

  const err = (k: string) => f.campos[k];
  return (
    <Dialogo abierto={abierto} titulo="Agendar tasación" onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        {propiedad ? (
          <p className="note">
            Se tasa <b>{propiedad.codigo}</b>.
          </p>
        ) : (
          <fieldset className="grupo">
            <legend>La propiedad</legend>
            <p className="note">Se crea en borrador a nombre de quien atiende la captación. Después completás el resto en su ficha.</p>
            <Campo etiqueta="Tipo" nombre="tipoId" tipo="select" defaultValue="" opciones={[{ valor: '', texto: 'Elegí el tipo' }, ...tipos.map((t) => ({ valor: String(t.id), texto: t.nombre }))]} error={err('propiedad.tipoId')} />
            <BuscadorUbicacion inicial={null} onCambio={setUbicacionId} error={err('propiedad.ubicacionId')} etiqueta="Barrio o localidad" />
            <div className="f3">
              <Campo etiqueta="Calle" nombre="calle" required maxLength={120} autoComplete="off" error={err('propiedad.calle')} />
              <Campo etiqueta="Altura" nombre="altura" maxLength={10} inputMode="numeric" error={err('propiedad.altura')} />
              <div className="f2">
                <Campo etiqueta="Piso" nombre="piso" maxLength={10} error={err('propiedad.piso')} />
                <Campo etiqueta="Depto" nombre="depto" maxLength={10} error={err('propiedad.depto')} />
              </div>
            </div>
            <div className="f2">
              <Campo etiqueta="Sup. cubierta (m²)" nombre="supCubierta" inputMode="decimal" error={err('propiedad.supCubierta')} ayuda="Si la sabés. Se usa para el cálculo." />
              <Campo etiqueta="Ambientes" nombre="ambientes" inputMode="numeric" error={err('propiedad.ambientes')} />
            </div>
          </fieldset>
        )}
        <div className="f3">
          <Campo etiqueta="Día" nombre="fecha" tipo="date" required defaultValue={sumarDias(fechaAr(new Date()), 1)} min={fechaAr(new Date())} error={err('fecha')} />
          <Campo etiqueta="Hora" nombre="hora" tipo="time" step={300} required defaultValue="10:00" error={err('hora')} />
          <Campo etiqueta="Duración" nombre="duracionMin" tipo="select" defaultValue={String(duracionMin)} opciones={opcionesDuracion(duracionMin)} error={err('duracionMin')} />
        </div>
        {tasadores.length === 0 ? (
          <AvisoError>No hay nadie con permiso para tasar. Pedile a un administrador que le asigne el rol de tasador a alguien.</AvisoError>
        ) : (
          <Campo etiqueta="Quién tasa" nombre="tasadorId" tipo="select" defaultValue={String(tasadorInicial)} opciones={opcionesTasador(tasadores, usuarioId)} error={err('tasadorId')} />
        )}
        <div className="f3">
          <Campo etiqueta="Operación" nombre="operacion" tipo="select" defaultValue={operacion} opciones={OPERACIONES_TASACION.map((o) => ({ valor: o, texto: NOMBRE_OPERACION_TASACION[o] }))} error={err('operacion')} />
          <Campo
            etiqueta="Moneda"
            nombre="moneda"
            tipo="select"
            defaultValue={operacion === 'venta' ? 'USD' : 'ARS'}
            opciones={[
              { valor: 'USD', texto: 'Dólares' },
              { valor: 'ARS', texto: 'Pesos' },
            ]}
            error={err('moneda')}
          />
          <Campo etiqueta="Cuánto pretende" nombre="valorPretendido" inputMode="numeric" error={err('valorPretendido')} ayuda="Opcional." />
        </div>
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando || tasadores.length === 0}>
            {f.enviando ? 'Guardando…' : 'Agendar'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** Cambiar el día, la hora o el tasador de una tasación agendada. */
export function DialogoReprogramarTasacion({
  abierto,
  onCerrar,
  tasacionId,
  inicio,
  fin,
  tasadorId,
  tasadores,
  usuarioId,
  duracionMin,
}: {
  abierto: boolean;
  onCerrar: () => void;
  tasacionId: number;
  inicio: string | null;
  fin: string | null;
  tasadorId: number | null;
  tasadores: { id: number; nombre: string }[];
  usuarioId: number;
  duracionMin: number;
}) {
  const router = useRouter();
  const f = useEnvio();
  const cerrar = () => (f.limpiar(), onCerrar());
  const actual = inicio && fin ? Math.round((new Date(fin).getTime() - new Date(inicio).getTime()) / 60_000) : duracionMin;

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim();
    void f.enviar(async () => {
      await patch(`/api/v1/tasaciones/${tasacionId}`, { accion: 'reprogramar', fecha: s('fecha'), hora: s('hora'), duracionMin: Number(s('duracionMin')), tasadorId: s('tasadorId') ? Number(s('tasadorId')) : null });
      cerrar();
      router.refresh();
    });
  };

  return (
    <Dialogo abierto={abierto} titulo={inicio ? 'Reprogramar tasación' : 'Agendar la visita'} onCerrar={cerrar}>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="f3">
          <Campo etiqueta="Día" nombre="fecha" tipo="date" required defaultValue={inicio ? fechaAr(new Date(inicio)) : sumarDias(fechaAr(new Date()), 1)} min={fechaAr(new Date())} error={f.campos.fecha} />
          <Campo etiqueta="Hora" nombre="hora" tipo="time" step={300} required defaultValue={inicio ? horaAr(new Date(inicio)) : '10:00'} error={f.campos.hora} />
          <Campo etiqueta="Duración" nombre="duracionMin" tipo="select" defaultValue={String(actual)} opciones={opcionesDuracion(actual)} error={f.campos.duracionMin} />
        </div>
        {tasadores.length > 0 && <Campo etiqueta="Quién tasa" nombre="tasadorId" tipo="select" defaultValue={String(tasadorId ?? usuarioId)} opciones={opcionesTasador(tasadores, usuarioId)} error={f.campos.tasadorId} />}
        <div className="acciones">
          <button type="button" className="btn" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : inicio ? 'Reprogramar' : 'Agendar'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
