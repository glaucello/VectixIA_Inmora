'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { sumaPorcentajes, type Titular } from '@/dominio/titulares';
import { api, borrar, patch, post } from '@/lib/api';

type Elegida = { id: number; nombre: string; detalle: string };

const pct = (n: number) => `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`;
/** "33,33" o "33.33" → 33.33; vacío → null. */
const aNumero = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').trim().replace(',', '.');
  return s ? Number(s) : null;
};

/** Titulares de la ficha: quiénes son los dueños, en qué porcentaje y con quién se habla. */
export function TitularesPropiedad(p: { propiedadId: number; titulares: Titular[]; puedeEditar: boolean; puedeVerPersonas: boolean; puedeCrearPersonas: boolean }) {
  const router = useRouter();
  const f = useEnvio();
  const [alta, setAlta] = useState(false);
  const [edicion, setEdicion] = useState<Titular | null>(null);
  const [quitar, setQuitar] = useState<Titular | null>(null);
  const [acceso, setAcceso] = useState<Titular | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState<Elegida[]>([]);
  const [elegida, setElegida] = useState<Elegida | null>(null);
  const [modo, setModo] = useState<'buscar' | 'nueva'>('buscar');
  const suma = sumaPorcentajes(p.titulares);
  const url = `/api/v1/propiedades/${p.propiedadId}/titulares`;

  useEffect(() => {
    const t = q.trim();
    if (!alta || t.length < 2 || elegida) return;
    const c = new AbortController();
    const h = setTimeout(() => {
      api<{ personas: Elegida[] }>(`/api/v1/personas?q=${encodeURIComponent(t)}`, { signal: c.signal })
        .then((r) => setResultados(r.personas))
        .catch(() => {});
    }, 250);
    return () => (clearTimeout(h), c.abort());
  }, [q, elegida, alta]);

  const cerrar = () => {
    f.limpiar();
    setAlta(false);
    setEdicion(null);
    setQuitar(null);
    setAcceso(null);
    setQ('');
    setResultados([]);
    setElegida(null);
    setModo('buscar');
  };
  const listo = () => (cerrar(), router.refresh());

  const agregar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const s = (k: string) => String(d.get(k) ?? '').trim() || null;
    void f.enviar(async () => {
      let personaId = elegida?.id ?? null;
      if (modo === 'nueva') {
        personaId = (await post<{ id: number }>('/api/v1/personas', { nombre: s('nombre') ?? '', apellido: s('apellido'), email: s('email'), telefono: s('telefono'), origen: 'otro' })).id;
      }
      if (!personaId) throw new Error('Elegí a la persona o cargala como nueva.');
      await post(url, { personaId, porcentaje: aNumero(d.get('porcentaje')), principal: d.get('principal') === 'on' });
      listo();
    });
  };

  return (
    <section className="card stk" aria-labelledby="h-titulares" id="titulares">
      <div className="bar" style={{ margin: 0 }}>
        <h2 id="h-titulares">Titulares</h2>
        {p.puedeEditar && p.puedeVerPersonas && (
          <button type="button" className="btn sm" onClick={() => (cerrar(), setAlta(true))}>
            + Titular
          </button>
        )}
      </div>
      {p.titulares.length === 0 ? (
        <p className="note">Sin titulares cargados. Sumá al propietario para tenerlo a mano y verlo en su ficha del CRM.</p>
      ) : (
        <ul className="titulares">
          {p.titulares.map((t) => (
            <li key={t.personaId}>
              <div className="llave-cab">
                {p.puedeVerPersonas ? (
                  <Link href={`/personas/${t.personaId}`}>
                    <b>{t.nombre}</b>
                  </Link>
                ) : (
                  <b>{t.nombre}</b>
                )}
                {t.principal && p.titulares.length > 1 && <EstadoChip tipo="pendiente">Principal</EstadoChip>}
                {t.portal === 'activo' && <EstadoChip tipo="positivo">Sigue la propiedad en el sitio</EstadoChip>}
                {t.portal === 'invitado' && <EstadoChip tipo="en-curso">Invitado al sitio</EstadoChip>}
              </div>
              <div className="note">
                {[t.porcentaje !== null ? pct(t.porcentaje) : null, t.contacto].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
              </div>
              {p.puedeEditar && (
                <div className="acciones">
                  <button type="button" className="btn sm" onClick={() => (cerrar(), setEdicion(t))}>
                    Editar
                  </button>
                  <button type="button" className="btn sm" onClick={() => (cerrar(), setQuitar(t))}>
                    Quitar
                  </button>
                  {t.portal !== 'activo' && (
                    <button type="button" className="btn sm" onClick={() => (cerrar(), setAviso(null), setAcceso(t))}>
                      {t.portal === 'invitado' ? 'Reenviar invitación' : 'Dar acceso al sitio'}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {suma > 0 && suma !== 100 && <p className="note">Los porcentajes cargados suman {pct(suma)}.</p>}
      {aviso && (
        <p className="aviso-ok" role="status">
          {aviso}
        </p>
      )}

      <Dialogo abierto={acceso !== null} titulo={acceso ? `Acceso al sitio para ${acceso.nombre}` : ''} onCerrar={cerrar}>
        {acceso && (
          <div className="cuerpo">
            {acceso.tieneEmail ? (
              <>
                <p>Le mandamos un correo para que elija su contraseña. Con su cuenta ve esta propiedad: estado, cuántas personas la miran y consultan, las visitas con la devolución que cargues para el propietario y los documentos.</p>
                <p className="note">Nunca ve quién la visitó ni quién consultó.</p>
              </>
            ) : (
              <p>Este titular no tiene correo cargado. Agregalo en su ficha del CRM y volvé a intentar.</p>
            )}
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={cerrar}>
                Cancelar
              </button>
              {acceso.tieneEmail && (
                <button
                  type="button"
                  className="btn p"
                  disabled={f.enviando}
                  onClick={() =>
                    void f.enviar(async () => {
                      const r = await post<{ resultado: 'invitada' | 'avisada' | 'reciente' }>(`${url}/${acceso.personaId}/acceso`, {});
                      const nombre = acceso.nombre;
                      cerrar();
                      setAviso(
                        r.resultado === 'invitada'
                          ? `Listo: le mandamos a ${nombre} el correo para elegir su contraseña. El enlace vale 7 días.`
                          : r.resultado === 'avisada'
                            ? `${nombre} ya tenía cuenta en el sitio: le avisamos por correo que puede seguir esta propiedad.`
                            : 'Ya le mandamos un correo hace menos de un minuto. Esperá un momento antes de reenviarlo.',
                      );
                      router.refresh();
                    })
                  }
                >
                  {f.enviando ? 'Enviando…' : 'Mandar el correo'}
                </button>
              )}
            </div>
          </div>
        )}
      </Dialogo>

      <Dialogo abierto={alta} titulo="Sumar titular" onCerrar={cerrar}>
        <form onSubmit={agregar} noValidate className="stk">
          {modo === 'buscar' &&
            (elegida ? (
              <div className="llave-cab">
                <div>
                  <b>{elegida.nombre}</b>
                  {elegida.detalle && <div className="note">{elegida.detalle}</div>}
                </div>
                <button type="button" className="btn sm" onClick={() => (setElegida(null), setQ(''))}>
                  Cambiar
                </button>
              </div>
            ) : (
              <div className="fld">
                <label htmlFor="buscar-titular">Buscar en el CRM por nombre, correo o teléfono</label>
                <input id="buscar-titular" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus autoComplete="off" />
                {q.trim().length >= 2 && (
                  <ul className="resultados-persona" aria-label="Personas encontradas">
                    {resultados.map((r) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => setElegida(r)}>
                          <b>{r.nombre}</b>
                          <span className="note">{r.detalle}</span>
                        </button>
                      </li>
                    ))}
                    {resultados.length === 0 && <li className="note">No hay nadie con esos datos.</li>}
                  </ul>
                )}
                {p.puedeCrearPersonas && (
                  <button type="button" className="linkbtn" onClick={() => setModo('nueva')}>
                    No está en el CRM: cargar persona nueva
                  </button>
                )}
              </div>
            ))}
          {modo === 'nueva' && (
            <>
              <div className="f2">
                <Campo etiqueta="Nombre o razón social" nombre="nombre" required autoFocus maxLength={120} error={f.campos.nombre} />
                <Campo etiqueta="Apellido" nombre="apellido" maxLength={120} error={f.campos.apellido} />
              </div>
              <div className="f2">
                <Campo etiqueta="Teléfono o WhatsApp" nombre="telefono" tipo="tel" maxLength={40} error={f.campos.telefono} ayuda="Con código de área: 221 444-5566." />
                <Campo etiqueta="Correo" nombre="email" tipo="email" maxLength={254} error={f.campos.email} />
              </div>
              <button type="button" className="linkbtn" onClick={() => setModo('buscar')}>
                Buscar en el CRM
              </button>
            </>
          )}
          <Campo etiqueta="Porcentaje (opcional)" nombre="porcentaje" inputMode="decimal" maxLength={6} error={f.campos.porcentaje} ayuda="Parte de la propiedad que le corresponde, por ejemplo 50." />
          {p.titulares.length > 0 && (
            <label className="chk">
              <input type="checkbox" name="principal" /> Es el interlocutor principal
            </label>
          )}
          {f.error && <AvisoError>{f.error}</AvisoError>}
          <div className="acciones">
            <button type="button" className="btn" onClick={cerrar}>
              Cancelar
            </button>
            <button type="submit" className="btn p" disabled={f.enviando || (modo === 'buscar' && !elegida)}>
              {f.enviando ? 'Guardando…' : 'Sumar titular'}
            </button>
          </div>
        </form>
      </Dialogo>

      <Dialogo abierto={edicion !== null} titulo={edicion ? `Titular: ${edicion.nombre}` : ''} onCerrar={cerrar}>
        {edicion && (
          <form
            noValidate
            className="stk"
            onSubmit={(ev) => {
              ev.preventDefault();
              const d = new FormData(ev.currentTarget);
              void f.enviar(async () => {
                await patch(`${url}/${edicion.personaId}`, { porcentaje: aNumero(d.get('porcentaje')), principal: edicion.principal || d.get('principal') === 'on' });
                listo();
              });
            }}
          >
            <Campo
              etiqueta="Porcentaje (opcional)"
              nombre="porcentaje"
              inputMode="decimal"
              maxLength={6}
              autoFocus
              defaultValue={edicion.porcentaje !== null ? String(edicion.porcentaje).replace('.', ',') : ''}
              error={f.campos.porcentaje}
            />
            {p.titulares.length > 1 &&
              (edicion.principal ? (
                <p className="note">Es el interlocutor principal. Para cambiarlo, elegí a otro titular como principal.</p>
              ) : (
                <label className="chk">
                  <input type="checkbox" name="principal" /> Pasa a ser el interlocutor principal
                </label>
              ))}
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={cerrar}>
                Cancelar
              </button>
              <button type="submit" className="btn p" disabled={f.enviando}>
                {f.enviando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </Dialogo>

      <Dialogo abierto={quitar !== null} titulo={quitar ? `Quitar a ${quitar.nombre}` : ''} onCerrar={cerrar}>
        {quitar && (
          <div className="cuerpo">
            <p>Deja de figurar como titular de esta propiedad. La persona sigue en el CRM.</p>
            {f.error && <AvisoError>{f.error}</AvisoError>}
            <div className="acciones">
              <button type="button" className="btn" onClick={cerrar}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn p"
                disabled={f.enviando}
                onClick={() =>
                  void f.enviar(async () => {
                    await borrar(`${url}/${quitar.personaId}`);
                    listo();
                  })
                }
              >
                {f.enviando ? 'Quitando…' : 'Quitar'}
              </button>
            </div>
          </div>
        )}
      </Dialogo>
    </section>
  );
}
