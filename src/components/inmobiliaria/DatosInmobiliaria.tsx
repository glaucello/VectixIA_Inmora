'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { LARGOS_INMOBILIARIA as L, whatsappLegible, type DatosInmobiliaria as Datos, type DatosMatriculado, type Matriculado } from '@/dominio/inmobiliaria';
import { patch, post, put } from '@/lib/api';

type Valores = Record<keyof Datos, string>;

const aTexto = (d: Datos): Valores => ({
  razonSocial: d.razonSocial ?? '',
  cuit: d.cuit ?? '',
  domicilio: d.domicilio ?? '',
  telefono: d.telefono ?? '',
  whatsapp: d.whatsapp ? whatsappLegible(d.whatsapp) : '',
  email: d.email ?? '',
  textoLegal: d.textoLegal ?? '',
});

export function DatosInmobiliaria({ datos, matriculados, puedeEditar }: { datos: Datos; matriculados: Matriculado[]; puedeEditar: boolean }) {
  return (
    <div className="stk">
      <div className="bar">
        <div>
          <h1 className="pt">Datos de la inmobiliaria</h1>
          <p className="note">Figuran en el portal, la ficha en PDF y los informes de tasación. Los cambios se ven en el momento.</p>
          {!puedeEditar && <p className="note">Podés verlos, pero los cambia un administrador.</p>}
        </div>
      </div>
      <Formulario datos={datos} puedeEditar={puedeEditar} />
      <Matriculados lista={matriculados} puedeEditar={puedeEditar} />
    </div>
  );
}

function Formulario({ datos, puedeEditar }: { datos: Datos; puedeEditar: boolean }) {
  const router = useRouter();
  const f = useEnvio();
  const [v, setV] = useState(() => aTexto(datos));
  const [guardado, setGuardado] = useState(false);

  const campo = (nombre: keyof Datos) => ({
    nombre,
    value: v[nombre],
    maxLength: nombre === 'cuit' ? 20 : nombre === 'whatsapp' ? L.telefono : L[nombre],
    readOnly: !puedeEditar,
    error: f.campos[nombre],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const valor = e.target.value;
      setGuardado(false);
      setV((x) => ({ ...x, [nombre]: valor }));
    },
  });

  return (
    <form
      noValidate
      className="stk"
      onSubmit={(e) => {
        e.preventDefault();
        setGuardado(false);
        void f.enviar(async () => {
          // Vuelven normalizados: el CUIT con guiones y el WhatsApp en formato internacional.
          const r = await put<{ datos: Datos }>('/api/v1/inmobiliaria', v);
          setV(aTexto(r.datos));
          setGuardado(true);
          router.refresh();
        });
      }}
    >
      <section className="card stk" aria-labelledby="t-contacto">
        <h2 id="t-contacto">Contacto</h2>
        <div className="g2-igual">
          <Campo tipo="tel" etiqueta="WhatsApp" {...campo('whatsapp')} autoComplete="off" ayuda="Celular con código de área. Activa el botón “Consultar por WhatsApp” de cada ficha." />
          <Campo tipo="tel" etiqueta="Teléfono" {...campo('telefono')} autoComplete="off" ayuda="Se muestra tal como lo escribas y activa el botón para llamar." />
          <Campo tipo="email" etiqueta="Correo" {...campo('email')} autoComplete="off" ayuda="El correo público, no el de una persona del equipo." />
          <Campo etiqueta="Domicilio" {...campo('domicilio')} autoComplete="off" ayuda="Aparece en el pie del portal." />
        </div>
      </section>

      <section className="card stk" aria-labelledby="t-legales">
        <h2 id="t-legales">Datos legales</h2>
        <div className="g2-igual">
          <Campo etiqueta="Razón social" {...campo('razonSocial')} autoComplete="off" ayuda="Como figura en ARCA. El nombre comercial se cambia en Identidad de marca." />
          <Campo etiqueta="CUIT" {...campo('cuit')} inputMode="numeric" autoComplete="off" ayuda="Con o sin guiones." />
        </div>
        <Campo tipo="area" etiqueta="Texto legal" {...campo('textoLegal')} ayuda="Va en el pie del portal y al final de la ficha en PDF. Opcional." />
      </section>

      {f.error && <AvisoError>{f.error}</AvisoError>}
      <div role="status">{guardado && <p className="aviso-ok">Datos guardados. Ya se ven en el portal.</p>}</div>
      {puedeEditar && (
        <div className="acciones fin">
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : 'Guardar datos'}
          </button>
        </div>
      )}
    </form>
  );
}

function Matriculados({ lista, puedeEditar }: { lista: Matriculado[]; puedeEditar: boolean }) {
  const router = useRouter();
  const f = useEnvio();
  const [editando, setEditando] = useState<Matriculado | 'nuevo' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const m = editando === 'nuevo' ? null : editando;
  const abrir = (x: Matriculado | 'nuevo') => (f.limpiar(), setAviso(null), setEditando(x));
  const cerrar = () => setEditando(null);
  const primero = !lista.some((x) => x.activo && x.id !== m?.id);

  return (
    <section className="card" aria-labelledby="t-corredores">
      <header>
        <div>
          <h2 id="t-corredores">Corredores matriculados</h2>
          <p className="note">El principal figura con su matrícula en el portal y en los documentos. Si alguien se va, desactivalo.</p>
        </div>
        {puedeEditar && (
          <button type="button" className="btn sm dk" onClick={() => abrir('nuevo')}>
            + Agregar corredor
          </button>
        )}
      </header>
      <div role="status">{aviso && <p className="aviso-ok">{aviso}</p>}</div>
      {lista.length === 0 ? (
        <p className="note">Todavía no hay corredores cargados. Hasta que agregues uno, el portal y los documentos salen sin matrícula.</p>
      ) : (
        <ul className="ck">
          {lista.map((x) => (
            <li key={x.id}>
              <div style={{ flex: 1, minWidth: 0, padding: '10px 0' }}>
                <b className="persona">{x.nombre}</b>
                <div className="note">
                  Matrícula {x.matricula}
                  {[x.colegio, x.jurisdiccion].filter(Boolean).map((t) => `, ${t}`)}
                </div>
                {x.activo && x.principal && <EstadoChip tipo="positivo">Principal</EstadoChip>}
                {!x.activo && <EstadoChip tipo="negativo">Inactivo</EstadoChip>}
              </div>
              {puedeEditar && (
                <button type="button" className="btn sm" onClick={() => abrir(x)}>
                  Editar<span className="sr-only"> {x.nombre}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialogo abierto={editando !== null} titulo={m ? `Editar a ${m.nombre}` : 'Agregar corredor'} onCerrar={cerrar}>
        {editando !== null && (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const t = (n: string) => String(d.get(n) ?? '');
              const cuerpo: DatosMatriculado = {
                nombre: t('nombre'), matricula: t('matricula'), colegio: t('colegio'), jurisdiccion: t('jurisdiccion'),
                principal: d.get('principal') === 'on', activo: m ? d.get('activo') === 'on' : true,
              };
              void f.enviar(async () => {
                if (m) await patch(`/api/v1/inmobiliaria/matriculados/${m.id}`, cuerpo);
                else await post('/api/v1/inmobiliaria/matriculados', cuerpo);
                cerrar();
                setAviso(m ? `Datos de ${cuerpo.nombre} guardados.` : `Agregaste a ${cuerpo.nombre}.`);
                router.refresh();
              });
            }}
          >
            <Campo etiqueta="Nombre y apellido" nombre="nombre" maxLength={L.nombre} defaultValue={m?.nombre} autoComplete="off" error={f.campos.nombre} />
            <Campo etiqueta="Matrícula" nombre="matricula" maxLength={L.matricula} defaultValue={m?.matricula} autoComplete="off" error={f.campos.matricula} ayuda="Solo el número, por ejemplo 1234." />
            <Campo etiqueta="Colegio (opcional)" nombre="colegio" maxLength={L.colegio} defaultValue={m?.colegio ?? ''} autoComplete="off" error={f.campos.colegio} ayuda="El que otorga la matrícula, por ejemplo CUCICBA." />
            <Campo etiqueta="Jurisdicción (opcional)" nombre="jurisdiccion" maxLength={L.jurisdiccion} defaultValue={m?.jurisdiccion ?? ''} autoComplete="off" error={f.campos.jurisdiccion} ayuda="Por ejemplo CABA o La Plata." />
            {primero ? (
              <input type="hidden" name="principal" value="on" />
            ) : (
              <label className="check">
                <input type="checkbox" name="principal" defaultChecked={m?.principal ?? false} />
                <span>Principal: figura en el portal y los documentos</span>
              </label>
            )}
            {m && (
              <label className="check">
                <input type="checkbox" name="activo" defaultChecked={m.activo} />
                <span>Activo</span>
              </label>
            )}
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={cerrar}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : m ? 'Guardar cambios' : 'Agregar corredor'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>
    </section>
  );
}
