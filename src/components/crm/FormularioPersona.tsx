'use client';

import { useRouter } from 'next/navigation';
import { NOMBRE_ORIGEN_PERSONA, ORIGENES_PERSONA, type DatosPersona } from '@/dominio/crm';
import { patch, post } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';

const DOCUMENTOS = [
  { valor: '', texto: 'Sin documento' },
  { valor: 'dni', texto: 'DNI' },
  { valor: 'cuit', texto: 'CUIT' },
  { valor: 'cuil', texto: 'CUIL' },
  { valor: 'pasaporte', texto: 'Pasaporte' },
  { valor: 'otro', texto: 'Otro' },
];

/** Alta ("Nueva persona") o edición de los datos de contacto. Si el correo o el teléfono ya existen, el servidor avisa de quién son. */
export function FormularioPersona({
  abierto,
  onCerrar,
  persona,
  equipo,
  puedeAsignar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  /** Con id: edición. */
  persona?: DatosPersona & { id: number };
  equipo: { id: number; nombre: string }[];
  puedeAsignar: boolean;
}) {
  const router = useRouter();
  const f = useEnvio();
  const p = persona;

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    const cuerpo = {
      nombre: s('nombre') ?? '',
      apellido: s('apellido'),
      email: s('email'),
      telefono: s('telefono'),
      documentoTipo: s('documentoTipo'),
      documentoNro: s('documentoNro'),
      origen: s('origen') ?? 'otro',
      notas: s('notas'),
      responsableId: puedeAsignar ? (s('responsableId') ? Number(s('responsableId')) : null) : (p?.responsableId ?? null),
    };
    void f.enviar(async () => {
      if (p) {
        await patch(`/api/v1/personas/${p.id}`, cuerpo);
        onCerrar();
        router.refresh();
      } else {
        const r = await post<{ id: number }>('/api/v1/personas', cuerpo);
        onCerrar();
        router.push(`/personas/${r.id}`);
      }
    });
  };

  return (
    <Dialogo abierto={abierto} titulo={p ? 'Editar datos' : 'Nueva persona'} onCerrar={() => (f.limpiar(), onCerrar())} ancho>
      <form method="post" onSubmit={enviar} noValidate>
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="f2">
          <Campo etiqueta="Nombre" nombre="nombre" required autoFocus maxLength={120} defaultValue={p?.nombre} error={f.campos.nombre} />
          <Campo etiqueta="Apellido" nombre="apellido" maxLength={120} defaultValue={p?.apellido ?? ''} error={f.campos.apellido} />
        </div>
        <div className="f2">
          <Campo etiqueta="Teléfono o WhatsApp" nombre="telefono" tipo="tel" maxLength={40} defaultValue={p?.telefono ?? ''} error={f.campos.telefono} ayuda="Con código de área: 221 444-5566." />
          <Campo etiqueta="Correo" nombre="email" tipo="email" maxLength={254} defaultValue={p?.email ?? ''} error={f.campos.email} />
        </div>
        <div className="f2">
          <Campo etiqueta="Documento" nombre="documentoTipo" tipo="select" defaultValue={p?.documentoTipo ?? ''} opciones={DOCUMENTOS} />
          <Campo etiqueta="Número" nombre="documentoNro" maxLength={20} defaultValue={p?.documentoNro ?? ''} error={f.campos.documentoNro} />
        </div>
        <div className="f2">
          <Campo etiqueta="Cómo llegó" nombre="origen" tipo="select" defaultValue={p?.origen ?? 'telefono'} opciones={ORIGENES_PERSONA.map((o) => ({ valor: o, texto: NOMBRE_ORIGEN_PERSONA[o] }))} />
          {puedeAsignar ? (
            <Campo
              etiqueta="Responsable"
              nombre="responsableId"
              tipo="select"
              defaultValue={p?.responsableId ? String(p.responsableId) : ''}
              error={f.campos.responsableId}
              opciones={[{ valor: '', texto: p ? 'Sin responsable' : 'Yo' }, ...equipo.map((e) => ({ valor: String(e.id), texto: e.nombre }))]}
            />
          ) : (
            <span />
          )}
        </div>
        <Campo etiqueta="Notas" nombre="notas" tipo="area" rows={3} maxLength={4000} defaultValue={p?.notas ?? ''} error={f.campos.notas} />
        <div className="acciones">
          <button type="button" className="btn" onClick={() => (f.limpiar(), onCerrar())}>
            Cancelar
          </button>
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : p ? 'Guardar cambios' : 'Crear persona'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
