'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import type { TokenApi } from '@/dominio/crm';
import { borrar, mensajeError, post } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';
import { fechaCorta, fechaHora } from './comun';

const ALCANCE: Record<string, string> = {
  'consultas.crear': 'Cargar consultas nuevas',
  'interacciones.crear': 'Agregar mensajes a la línea de tiempo',
};

/** Integraciones: correo saliente, tokens de la API de entrada y cómo usarla. */
export function Integraciones({ tokens, base, correo }: { tokens: TokenApi[]; base: string; correo?: React.ReactNode }) {
  const router = useRouter();
  const f = useEnvio();
  const [nuevo, setNuevo] = useState(false);
  const [creado, setCreado] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [revocar, setRevocar] = useState<TokenApi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = `${base}/api/v1/entrada`;

  const crear = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    void f.enviar(async () => {
      const r = await post<{ token: string }>('/api/v1/integraciones/tokens', {
        nombre: String(d.get('nombre') ?? ''),
        alcances: d.getAll('alcances').map(String),
        venceEnDias: d.get('vence') ? Number(d.get('vence')) : null,
      });
      setNuevo(false);
      setCopiado(false);
      setCreado(r.token);
      router.refresh();
    });
  };

  async function confirmarRevocar() {
    if (!revocar) return;
    setError(null);
    try {
      await borrar(`/api/v1/integraciones/tokens/${revocar.id}`);
      setRevocar(null);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Integraciones</h1>
          <p className="note">El correo con el que sale todo lo que manda el sistema, y los tokens para que n8n, Zernio u otro sistema carguen consultas y mensajes en el CRM.</p>
        </div>
      </div>
      {correo}
      {error && <AvisoError>{error}</AvisoError>}

      <section className="card stk" aria-labelledby="t-tokens">
        <div className="bar">
          <h2 id="t-tokens">Tokens de la API</h2>
          <button type="button" className="btn p" onClick={() => (f.limpiar(), setNuevo(true))}>
            + Nuevo token
          </button>
        </div>
        {tokens.length === 0 ? (
          <p className="note">Todavía no hay tokens.</p>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Permisos</th>
                  <th scope="col">Último uso</th>
                  <th scope="col">Vence</th>
                  <th scope="col">Estado</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <b>{t.nombre}</b>
                      <div className="note">
                        <code>{t.prefijo}…</code> · {t.creadoPor ?? 'sin dato'} · {fechaCorta(t.creadoEn)}
                      </div>
                    </td>
                    <td>{t.alcances.map((a) => ALCANCE[a] ?? a).join(', ')}</td>
                    <td className="note">{t.ultimoUso ? fechaHora(t.ultimoUso) : 'Nunca'}</td>
                    <td className="note">{t.venceEn ? fechaCorta(t.venceEn) : 'No vence'}</td>
                    <td>
                      {t.estado === 'activo' ? <EstadoChip tipo="positivo">Activo</EstadoChip> : t.estado === 'vencido' ? <EstadoChip tipo="atencion">Vencido</EstadoChip> : <EstadoChip tipo="negativo">Revocado</EstadoChip>}
                    </td>
                    <td>
                      {t.estado !== 'revocado' && (
                        <button type="button" className="linkbtn" onClick={() => setRevocar(t)}>
                          Revocar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card stk" aria-labelledby="t-api">
        <h2 id="t-api">Cómo se usa</h2>
        <p>
          Cada pedido lleva el token en la cabecera <code>Authorization: Bearer …</code> y, para no duplicar si se reintenta, una <code>Idempotency-Key</code> única por mensaje. Hasta 60 pedidos por minuto por token.
        </p>
        <h3 className="sub">Consulta nueva</h3>
        <p className="note">
          Busca a la persona por correo o teléfono (no la duplica), crea o reusa la oportunidad, la asigna y avisa. Responde <code>201</code> si la oportunidad es nueva y <code>200</code> si se sumó a una abierta.
        </p>
        <pre className="codigo">{`POST ${url}/consultas
Authorization: Bearer inm_…
Idempotency-Key: wa-3EB0C1A2
Content-Type: application/json

{
  "canal": "whatsapp",
  "nombre": "Lucía",
  "telefono": "5492214445566",
  "mensaje": "Hola, ¿sigue disponible el depto?",
  "propiedad_codigo": "P-0012",
  "externo_id": "wamid.HBgM…"
}`}</pre>
        <h3 className="sub">Mensaje en la línea de tiempo</h3>
        <p className="note">
          Agrega un mensaje a la ficha de una persona que ya existe. Responde <code>404</code> si no hay nadie con ese correo o teléfono. Un mensaje saliente cuenta como primera respuesta.
        </p>
        <pre className="codigo">{`POST ${url}/interacciones
Authorization: Bearer inm_…
Idempotency-Key: wa-3EB0C1A3
Content-Type: application/json

{
  "tipo": "whatsapp",
  "direccion": "saliente",
  "telefono": "5492214445566",
  "resumen": "Le mandamos 3 opciones en Tolosa.",
  "externo_id": "wamid.HBgN…"
}`}</pre>
      </section>

      <Dialogo abierto={nuevo} titulo="Nuevo token" onCerrar={() => setNuevo(false)}>
        <form method="post" onSubmit={crear} noValidate>
          {f.error && <AvisoError>{f.error}</AvisoError>}
          <Campo etiqueta="Nombre" nombre="nombre" required autoFocus maxLength={80} placeholder="n8n WhatsApp" error={f.campos.nombre} ayuda="Para reconocerlo después: qué sistema lo usa." />
          <fieldset className="grupo">
            <legend>Qué puede hacer</legend>
            {Object.entries(ALCANCE).map(([k, v]) => (
              <label key={k} className="chk">
                <input type="checkbox" name="alcances" value={k} defaultChecked />
                {v}
              </label>
            ))}
            {f.campos.alcances && <span className="error">{f.campos.alcances}</span>}
          </fieldset>
          <Campo
            etiqueta="Vence"
            nombre="vence"
            tipo="select"
            defaultValue="365"
            opciones={[
              { valor: '90', texto: 'En 3 meses' },
              { valor: '365', texto: 'En 1 año' },
              { valor: '730', texto: 'En 2 años' },
              { valor: '', texto: 'No vence' },
            ]}
          />
          <div className="acciones">
            <button type="button" className="btn" onClick={() => setNuevo(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn p" disabled={f.enviando}>
              {f.enviando ? 'Creando…' : 'Crear token'}
            </button>
          </div>
        </form>
      </Dialogo>

      <Dialogo abierto={creado !== null} titulo="Token creado" onCerrar={() => setCreado(null)}>
        <div className="cuerpo">
          <p>
            <b>Copialo ahora:</b> es la única vez que se muestra. Guardalo en la configuración de n8n o Zernio, nunca en un mensaje o un documento compartido.
          </p>
          <div className="secreto">{creado}</div>
          <div className="acciones">
            <button
              type="button"
              className="btn"
              onClick={() =>
                creado &&
                navigator.clipboard.writeText(creado).then(
                  () => setCopiado(true),
                  () => setCopiado(false),
                )
              }
            >
              {copiado ? 'Copiado' : 'Copiar'}
            </button>
            <button type="button" className="btn p" onClick={() => setCreado(null)}>
              Listo
            </button>
          </div>
          <p className="sr-only" aria-live="polite">
            {copiado ? 'Token copiado.' : ''}
          </p>
        </div>
      </Dialogo>

      <Dialogo abierto={revocar !== null} titulo="Revocar token" onCerrar={() => setRevocar(null)}>
        <div className="cuerpo">
          <p>
            <b>{revocar?.nombre}</b> deja de funcionar ya mismo. Lo que lo use va a recibir error 401 hasta que le cargues un token nuevo.
          </p>
          <div className="acciones">
            <button type="button" className="btn" onClick={() => setRevocar(null)}>
              Cancelar
            </button>
            <button type="button" className="btn dk" onClick={() => void confirmarRevocar()}>
              Revocar
            </button>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
